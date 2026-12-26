import secrets
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import now
from app.errors import AppError
from app.models import (
    Campaign,
    Order,
    OrderItem,
    OrderStatus,
    Product,
    ProductStatus,
    ReturnRequest,
    Store,
)
from app.schemas import CartLine, OrderIn

S = OrderStatus
NEXT_STATUSES = {
    S.NEW: {S.CONFIRMED, S.CANCELLED},
    S.CONFIRMED: {S.SHIPPED, S.CANCELLED},
    S.SHIPPED: {S.DELIVERED, S.REFUSED},
    S.DELIVERED: {S.RETURNED},
}
OPEN_STATUSES = (S.NEW, S.CONFIRMED, S.SHIPPED)
TIMESTAMP_FOR = {
    S.CONFIRMED: "confirmed_at",
    S.SHIPPED: "shipped_at",
    S.DELIVERED: "delivered_at",
    S.REFUSED: "closed_at",
    S.CANCELLED: "closed_at",
    S.RETURNED: "closed_at",
}
MAX_ORDERS_PER_PHONE_PER_DAY = 5
DEFECT_RETURN_DAYS = 30


def shipping_fee_for(store: Store, governorate: str | None, subtotal: Decimal) -> Decimal:
    if store.free_shipping_over is not None and subtotal >= store.free_shipping_over:
        return Decimal(0)
    special = store.shipping_fees_by_governorate.get(governorate or "")
    return store.shipping_fee if special is None else Decimal(str(special))


def load_cart(db: Session, store: Store, lines: list[CartLine]) -> list[tuple[Product, int]]:
    """Prices always come from the database, never from the browser."""
    quantities: dict[str, int] = {}
    for line in lines:
        quantities[line.product_id] = quantities.get(line.product_id, 0) + line.quantity
    products = db.scalars(
        select(Product).where(
            Product.id.in_(quantities),
            Product.store_id == store.id,
            Product.status == ProductStatus.PUBLISHED,
        )
    ).all()
    missing = set(quantities) - {product.id for product in products}
    if missing:
        raise AppError(409, "unavailable", "A product is no longer for sale", sorted(missing))
    # Sorted so two orders for the same products always lock rows in the same order.
    return [(p, quantities[p.id]) for p in sorted(products, key=lambda p: p.id)]


def cart_totals(store: Store, cart: list[tuple[Product, int]], governorate: str | None) -> dict:
    subtotal = sum((product.price * quantity for product, quantity in cart), Decimal(0))
    shipping = shipping_fee_for(store, governorate, subtotal)
    return {"subtotal": subtotal, "shipping_fee": shipping, "total": subtotal + shipping}


def find_risks(db: Session, store: Store, data: OrderIn, product_ids: set[str]) -> list[str]:
    earlier = db.scalars(
        select(Order).where(Order.store_id == store.id, Order.phone == data.phone)
    ).all()
    still_open = [order for order in earlier if order.status in OPEN_STATUSES]
    since = now() - timedelta(days=1)
    risks = []
    if any(order.status == S.REFUSED for order in earlier):
        risks.append("refused_before")
    if any(
        order.created_at > since and product_ids & {item.product_id for item in order.items}
        for order in still_open
    ):
        risks.append("possible_duplicate")
    if len(still_open) >= 3:
        risks.append("many_open_orders")
    if len(data.address.strip()) < 12:
        risks.append("short_address")
    return risks


def take_stock(db: Session, product: Product, quantity: int) -> None:
    """One UPDATE that checks and subtracts, so two shoppers cannot buy the last item."""
    taken = db.execute(
        update(Product)
        .where(
            Product.id == product.id,
            Product.stock >= quantity,
            Product.status == ProductStatus.PUBLISHED,
        )
        .values(stock=Product.stock - quantity)
        .execution_options(synchronize_session=False)
    )
    if taken.rowcount != 1:
        db.rollback()
        raise AppError(409, "out_of_stock", "Not enough stock", [product.id])


def place_order(db: Session, store: Store, data: OrderIn, *, by_merchant: bool = False) -> Order:
    same_request = select(Order).where(
        Order.store_id == store.id, Order.idempotency_key == data.idempotency_key
    )
    if existing := db.scalar(same_request):
        return existing
    if data.payment_method == "transfer" and not store.transfer_details:
        raise AppError(409, "payment_unavailable", "This store does not accept transfers")
    if not by_merchant:
        recent = db.scalar(
            select(func.count())
            .select_from(Order)
            .where(
                Order.store_id == store.id,
                Order.phone == data.phone,
                Order.created_at > now() - timedelta(days=1),
            )
        )
        if recent >= MAX_ORDERS_PER_PHONE_PER_DAY:
            raise AppError(429, "too_many_orders", "Too many orders from this number today")

    cart = load_cart(db, store, data.items)
    totals = cart_totals(store, cart, data.governorate)
    risks = find_risks(db, store, data, {product.id for product, _ in cart})
    campaign_id = None
    if data.campaign_code:
        campaign_id = db.scalar(
            select(Campaign.id).where(
                Campaign.store_id == store.id, Campaign.code == data.campaign_code
            )
        )

    next_number = db.scalar(
        update(Store)
        .where(Store.id == store.id)
        .values(next_order_number=Store.next_order_number + 1)
        .returning(Store.next_order_number)
        .execution_options(synchronize_session=False)
    )
    # That update locked the store row, so an identical request that ran first is visible now.
    if existing := db.scalar(same_request):
        db.rollback()
        return existing
    for product, quantity in cart:
        take_stock(db, product, quantity)

    is_cod = data.payment_method == "cod"
    fee = totals["total"] * store.collection_fee_percent / 100 if is_cod else Decimal(0)
    order = Order(
        store_id=store.id,
        number=next_number - 1,
        public_token=secrets.token_urlsafe(24),
        idempotency_key=data.idempotency_key,
        channel=data.channel if by_merchant else "store",
        campaign_id=campaign_id,
        customer_name=data.customer_name,
        phone=data.phone,
        governorate=data.governorate,
        city=data.city,
        address=data.address,
        note=data.note,
        risk_flags=risks,
        payment_method=data.payment_method,
        courier_cost=store.courier_cost,
        packaging_cost=store.packaging_cost,
        collection_fee=fee,
        **totals,
    )
    order.items = [
        OrderItem(
            product_id=product.id,
            title_ar=product.title_ar,
            title_en=product.title_en,
            unit_price=product.price,
            unit_cost=product.cost_price,
            quantity=quantity,
        )
        for product, quantity in cart
    ]
    db.add(order)
    try:
        db.commit()
    except IntegrityError:
        # The same checkout was submitted twice at once; the other one won.
        db.rollback()
        if existing := db.scalar(same_request):
            return existing
        raise
    return order


def change_status(
    db: Session,
    order: Order,
    target: OrderStatus,
    *,
    courier: str = "",
    tracking_number: str = "",
    reason: str = "",
    restock: bool = True,
) -> Order:
    current = OrderStatus(order.status)
    if target not in NEXT_STATUSES.get(current, set()):
        raise AppError(409, "wrong_status", f"An order cannot go from {current} to {target}")
    if target == S.SHIPPED and not courier.strip():
        raise AppError(422, "courier_missing", "Say which courier is carrying the order")

    values: dict = {"status": target, TIMESTAMP_FOR[target]: now()}
    if target == S.SHIPPED:
        values |= {"courier": courier.strip(), "tracking_number": tracking_number.strip()}
    if target == S.DELIVERED and order.payment_method == "cod":
        values["is_paid"] = True
    if reason:
        values["close_reason"] = reason

    # Matching on the old status means a double click cannot return stock twice.
    changed = db.execute(
        update(Order)
        .where(Order.id == order.id, Order.status == current)
        .values(**values)
        .execution_options(synchronize_session=False)
    )
    if changed.rowcount != 1:
        db.rollback()
        raise AppError(409, "wrong_status", "Someone else just changed this order")
    if target in (S.CANCELLED, S.REFUSED, S.RETURNED) and restock:
        for item in sorted(order.items, key=lambda item: item.product_id or ""):
            db.execute(
                update(Product)
                .where(Product.id == item.product_id)
                .values(stock=Product.stock + item.quantity)
                .execution_options(synchronize_session=False)
            )
    db.commit()
    db.refresh(order)
    return order


def return_deadlines(order: Order) -> dict:
    """The law gives 14 days for any reason and 30 for faulty goods; a store may give more."""
    if order.status != S.DELIVERED or order.delivered_at is None:
        return {"any_reason": None, "defective": None}
    any_reason = max(order.store.return_window_days, 14)
    return {
        "any_reason": order.delivered_at + timedelta(days=any_reason),
        "defective": order.delivered_at + timedelta(days=max(any_reason, DEFECT_RETURN_DAYS)),
    }


def request_return(
    db: Session, order: Order, wants: str, is_defective: bool, reason: str
) -> ReturnRequest:
    deadline = return_deadlines(order)["defective" if is_defective else "any_reason"]
    if deadline is None:
        raise AppError(409, "not_delivered", "Only delivered orders can be returned")
    if now() > deadline:
        raise AppError(409, "return_too_late", "The return period has ended")
    if any(request.status in ("requested", "approved") for request in order.return_requests):
        raise AppError(409, "return_exists", "There is already an open return request")
    request = ReturnRequest(
        order_id=order.id, wants=wants, is_defective=is_defective, reason=reason
    )
    db.add(request)
    db.commit()
    return request


def decide_return(
    db: Session, request: ReturnRequest, decision: str, note: str, restock: bool
) -> None:
    allowed = {"requested": {"approved", "rejected"}, "approved": {"completed"}}
    if decision not in allowed.get(request.status, set()):
        raise AppError(409, "wrong_status", "This return was already handled")
    if decision == "rejected" and not note.strip():
        raise AppError(422, "note_missing", "Tell the customer why")
    request.status = decision
    request.merchant_note = note.strip() or request.merchant_note
    if decision == "completed" and request.wants == "refund":
        change_status(db, request.order, S.RETURNED, reason=request.reason, restock=restock)
    else:
        db.commit()
