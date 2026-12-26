from decimal import Decimal
from typing import Literal

from fastapi import APIRouter
from sqlalchemy import or_, select

from app.db import now
from app.deps import CurrentSupplier, CurrentUser, Db, Merchant, OwnedStore
from app.errors import AppError, not_found
from app.models import Product, QuoteRequest, Supplier, SupplierProduct
from app.routers.products import present
from app.schemas import (
    ProductOut,
    QuoteAnswerIn,
    QuoteIn,
    QuoteOut,
    SupplierIn,
    SupplierOut,
    SupplierProductIn,
    SupplierProductOut,
)

router = APIRouter(tags=["suppliers"])


# --- The supplier's side ----------------------------------------------------


@router.put("/supplier/profile", response_model=SupplierOut)
def save_profile(data: SupplierIn, user: CurrentUser, db: Db):
    if user.role != "supplier":
        raise AppError(403, "suppliers_only", "This needs a supplier account")
    supplier = db.scalar(select(Supplier).where(Supplier.user_id == user.id))
    if supplier is None:
        supplier = Supplier(user_id=user.id)
        db.add(supplier)
    for field, value in data.model_dump().items():
        setattr(supplier, field, value)
    db.commit()
    return supplier


@router.get("/supplier/profile")
def my_profile(supplier: CurrentSupplier):
    return {**SupplierOut.model_validate(supplier).model_dump(), "phone": supplier.phone}


@router.get("/supplier/products", response_model=list[SupplierProductOut])
def my_products(supplier: CurrentSupplier, db: Db):
    return db.scalars(
        select(SupplierProduct)
        .where(SupplierProduct.supplier_id == supplier.id)
        .order_by(SupplierProduct.created_at.desc())
    ).all()


@router.post("/supplier/products", response_model=SupplierProductOut, status_code=201)
def add_product(data: SupplierProductIn, supplier: CurrentSupplier, db: Db):
    product = SupplierProduct(supplier_id=supplier.id, **data.model_dump())
    db.add(product)
    db.commit()
    return product


@router.put("/supplier/products/{offer_id}", response_model=SupplierProductOut)
def update_product(offer_id: str, data: SupplierProductIn, supplier: CurrentSupplier, db: Db):
    product = db.scalar(
        select(SupplierProduct).where(
            SupplierProduct.id == offer_id, SupplierProduct.supplier_id == supplier.id
        )
    )
    if product is None:
        raise not_found("Product")
    for field, value in data.model_dump().items():
        setattr(product, field, value)
    db.commit()
    return product


def present_quote(quote: QuoteRequest) -> QuoteOut:
    """Phone numbers are shared once the supplier has answered, never before."""
    out = QuoteOut.model_validate(quote)
    out.store_name = quote.store.name_ar
    if quote.status != "open":
        out.store_phone = quote.store.phone
        out.supplier_phone = quote.supplier_product.supplier.phone
    return out


@router.get("/supplier/quotes", response_model=list[QuoteOut])
def incoming_quotes(supplier: CurrentSupplier, db: Db):
    quotes = db.scalars(
        select(QuoteRequest)
        .join(QuoteRequest.supplier_product)
        .where(SupplierProduct.supplier_id == supplier.id)
        .order_by(QuoteRequest.created_at.desc())
        .limit(100)
    )
    return [present_quote(quote) for quote in quotes]


@router.post("/supplier/quotes/{quote_id}/answer", response_model=QuoteOut)
def answer_quote(quote_id: str, data: QuoteAnswerIn, supplier: CurrentSupplier, db: Db):
    quote = db.scalar(
        select(QuoteRequest)
        .join(QuoteRequest.supplier_product)
        .where(QuoteRequest.id == quote_id, SupplierProduct.supplier_id == supplier.id)
    )
    if quote is None:
        raise not_found("Quote request")
    if quote.status not in ("open", "answered"):
        raise AppError(409, "wrong_status", "The merchant already decided on this quote")
    quote.unit_price, quote.lead_time_days = data.unit_price, data.lead_time_days
    quote.supplier_note, quote.status, quote.answered_at = data.note, "answered", now()
    db.commit()
    return present_quote(quote)


# --- The merchant's side ----------------------------------------------------


@router.get("/market", response_model=list[SupplierProductOut])
def browse(
    _user: Merchant,
    db: Db,
    words: str = "",
    max_price: Decimal | None = None,
    sort: Literal["price", "lead_time", "newest"] = "price",
):
    order = {
        "price": SupplierProduct.wholesale_price,
        "lead_time": SupplierProduct.lead_time_days,
        "newest": SupplierProduct.created_at.desc(),
    }[sort]
    query = select(SupplierProduct).where(SupplierProduct.is_active)
    for word in words.split()[:6]:
        query = query.where(
            or_(
                SupplierProduct.title.icontains(word, autoescape=True),
                SupplierProduct.category.icontains(word, autoescape=True),
            )
        )
    if max_price is not None:
        query = query.where(SupplierProduct.wholesale_price <= max_price)
    return db.scalars(query.order_by(order).limit(60)).all()


@router.get("/stores/{store_id}/quotes", response_model=list[QuoteOut])
def my_quotes(store: OwnedStore, db: Db):
    quotes = db.scalars(
        select(QuoteRequest)
        .where(QuoteRequest.store_id == store.id)
        .order_by(QuoteRequest.created_at.desc())
    )
    return [present_quote(quote) for quote in quotes]


@router.post("/stores/{store_id}/quotes", response_model=QuoteOut, status_code=201)
def request_quote(data: QuoteIn, store: OwnedStore, db: Db):
    offer = db.get(SupplierProduct, data.supplier_product_id)
    if offer is None or not offer.is_active:
        raise not_found("Product")
    if data.quantity < offer.min_quantity:
        raise AppError(422, "below_minimum", "Below the minimum quantity", offer.min_quantity)
    quote = QuoteRequest(store_id=store.id, **data.model_dump())
    db.add(quote)
    db.commit()
    return present_quote(quote)


@router.post("/stores/{store_id}/quotes/{quote_id}/{decision}", response_model=QuoteOut)
def decide_quote(quote_id: str, decision: Literal["accept", "decline"], store: OwnedStore, db: Db):
    """Accepting tells the supplier yes. The two sides settle payment and delivery directly."""
    quote = db.scalar(
        select(QuoteRequest).where(QuoteRequest.id == quote_id, QuoteRequest.store_id == store.id)
    )
    if quote is None:
        raise not_found("Quote request")
    if quote.status != "answered":
        raise AppError(409, "wrong_status", "There is no offer to decide on")
    quote.status = "accepted" if decision == "accept" else "declined"
    db.commit()
    return present_quote(quote)


@router.post(
    "/stores/{store_id}/market/{offer_id}/import", response_model=ProductOut, status_code=201
)
def import_product(offer_id: str, store: OwnedStore, db: Db):
    """Copy an offer into the store as a draft, at the agreed price if there is one."""
    offer = db.get(SupplierProduct, offer_id)
    if offer is None or not offer.is_active:
        raise not_found("Product")
    agreed = db.scalar(
        select(QuoteRequest.unit_price)
        .where(
            QuoteRequest.store_id == store.id,
            QuoteRequest.supplier_product_id == offer.id,
            QuoteRequest.status == "accepted",
        )
        .order_by(QuoteRequest.answered_at.desc())
    )
    product = Product(
        store_id=store.id,
        supplier_product_id=offer.id,
        raw_name=offer.title,
        notes=offer.description,
        cost_price=agreed or offer.wholesale_price,
    )
    db.add(product)
    db.commit()
    return present(product, offer.stock)
