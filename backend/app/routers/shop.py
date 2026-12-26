"""Everything a shopper can reach without an account."""

import secrets

from fastapi import APIRouter
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.ai import support
from app.deps import Db, OptionalUser
from app.egypt import GOVERNORATES
from app.errors import AppError, not_found
from app.models import Order, Product, ProductImage, ProductStatus, Store, SupportChat, User
from app.schemas import CartIn, ChatIn, OrderIn, ReturnIn, SupportMessageOut
from app.services import orders
from app.services.media import SIZES, image_path

router = APIRouter(tags=["shop"])


def find_shop(db: Db, slug: str, user: User | None) -> Store:
    store = db.scalar(select(Store).where(Store.slug == slug))
    if store is None or not (store.is_published or (user and user.id == store.owner_id)):
        raise not_found("Store")
    return store


def open_shop(db: Db, slug: str) -> Store:
    store = db.scalar(select(Store).where(Store.slug == slug, Store.is_published))
    if store is None:
        raise AppError(409, "store_closed", "This store is not open")
    return store


def public_product(product: Product) -> dict:
    """Cost, notes, stock counts and unapproved photos are deliberately left out."""
    photos = [i for i in product.images if i.is_approved and i.status == "ready"]
    photos.sort(key=lambda image: image.kind == "original")
    return {
        "id": product.id,
        "title_ar": product.title_ar,
        "title_en": product.title_en or product.title_ar,
        "description_ar": product.description_ar,
        "description_en": product.description_en or product.description_ar,
        "category": product.category,
        "specs": [
            {key: spec.get(key, "") for key in ("name_ar", "name_en", "value_ar", "value_en")}
            for spec in product.attributes
        ],
        "price": float(product.price),
        "in_stock": product.stock > 0,
        "max_quantity": min(product.stock, 20),
        "images": [image.id for image in photos],
    }


@router.get("/governorates")
def governorates():
    return [{"code": code, "ar": ar, "en": en} for code, (ar, en) in GOVERNORATES.items()]


@router.get("/shop/{slug}")
def get_shop(slug: str, db: Db, user: OptionalUser):
    store = find_shop(db, slug, user)
    products = db.scalars(
        select(Product)
        .options(selectinload(Product.images))
        .where(Product.store_id == store.id, Product.status == ProductStatus.PUBLISHED)
        .order_by(Product.published_at.desc())
    )
    public = (
        "slug is_published name_ar name_en tagline_ar tagline_en about_ar about_en primary_color "
        "accent_color categories phone whatsapp address transfer_details return_window_days"
    ).split()
    return {
        **{field: getattr(store, field) for field in public},
        "shipping_fee": float(store.shipping_fee),
        "free_shipping_over": (
            None if store.free_shipping_over is None else float(store.free_shipping_over)
        ),
        "products": [public_product(product) for product in products],
    }


@router.post("/shop/{slug}/totals")
def totals(slug: str, data: CartIn, db: Db, user: OptionalUser):
    store = find_shop(db, slug, user)
    cart = orders.load_cart(db, store, data.items)
    return {
        key: float(value)
        for key, value in orders.cart_totals(store, cart, data.governorate).items()
    }


@router.post("/shop/{slug}/orders", status_code=201)
def place_order(slug: str, data: OrderIn, db: Db):
    order = orders.place_order(db, open_shop(db, slug), data)
    return {"number": order.number, "token": order.public_token}


def by_token(db: Db, token: str) -> Order:
    order = db.scalar(select(Order).where(Order.public_token == token))
    if order is None:
        raise not_found("Order")
    return order


def public_order(order: Order) -> dict:
    """No name, phone or address: tracking links get forwarded."""
    store = order.store
    latest = order.return_requests[-1] if order.return_requests else None
    return {
        "number": order.number,
        "status": order.status,
        "created_at": order.created_at,
        "payment_method": order.payment_method,
        "is_paid": order.is_paid,
        "subtotal": float(order.subtotal),
        "shipping_fee": float(order.shipping_fee),
        "total": float(order.total),
        "courier": order.courier,
        "tracking_number": order.tracking_number,
        "items": [
            {
                "title_ar": item.title_ar,
                "title_en": item.title_en or item.title_ar,
                "quantity": item.quantity,
                "unit_price": float(item.unit_price),
            }
            for item in order.items
        ],
        "return_deadlines": orders.return_deadlines(order),
        "return_request": latest
        and {
            "status": latest.status,
            "wants": latest.wants,
            "merchant_note": latest.merchant_note,
        },
        "store": {
            key: getattr(store, key)
            for key in ("slug", "name_ar", "name_en", "phone", "whatsapp", "primary_color")
        },
        "transfer_details": (store.transfer_details if order.payment_method == "transfer" else ""),
    }


@router.get("/track/{token}")
def track(token: str, db: Db):
    return public_order(by_token(db, token))


@router.post("/track/{token}/returns", status_code=201)
def request_return(token: str, data: ReturnIn, db: Db):
    order = by_token(db, token)
    orders.request_return(db, order, data.wants, data.is_defective, data.reason)
    db.refresh(order)
    return public_order(order)


# --- Support chat -----------------------------------------------------------


def find_chat(db: Db, store: Store, chat_id: str) -> SupportChat:
    chat = db.scalar(
        select(SupportChat).where(SupportChat.id == chat_id, SupportChat.store_id == store.id)
    )
    if chat is None:
        raise not_found("Chat")
    return chat


def present_chat(chat: SupportChat) -> dict:
    return {
        "id": chat.id,
        "waiting_for_owner": chat.needs_human,
        "messages": [SupportMessageOut.model_validate(m) for m in chat.messages],
    }


@router.post("/shop/{slug}/chats", status_code=201)
def start_chat(slug: str, data: ChatIn, db: Db):
    store = open_shop(db, slug)
    chat = SupportChat(id=secrets.token_urlsafe(24), store_id=store.id)
    db.add(chat)
    db.commit()
    support.answer(db, store, chat, data.text)
    db.refresh(chat)
    return present_chat(chat)


@router.get("/shop/{slug}/chats/{chat_id}")
def read_chat(slug: str, chat_id: str, db: Db):
    return present_chat(find_chat(db, open_shop(db, slug), chat_id))


@router.post("/shop/{slug}/chats/{chat_id}")
def continue_chat(slug: str, chat_id: str, data: ChatIn, db: Db):
    store = open_shop(db, slug)
    chat = find_chat(db, store, chat_id)
    support.answer(db, store, chat, data.text)
    db.refresh(chat)
    return present_chat(chat)


# --- Photos -----------------------------------------------------------------


@router.get("/media/{image_id}")
def get_image(image_id: str, db: Db, user: OptionalUser, size: str = "full"):
    image = db.get(ProductImage, image_id)
    if image is None or size not in SIZES or image.status != "ready":
        raise not_found("Photo")
    on_sale = (
        image.is_approved
        and image.product is not None
        and image.product.status == ProductStatus.PUBLISHED
    )
    if not on_sale:
        store = db.get(Store, image.store_id)
        if user is None or user.id != store.owner_id:
            raise not_found("Photo")
    path = image_path(image_id, size)
    if not path.is_file():
        raise not_found("Photo")
    cache = "public, max-age=86400" if on_sale else "private, max-age=60"
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": cache})
