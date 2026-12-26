from fastapi import APIRouter
from sqlalchemy import select, update
from sqlalchemy.orm import selectinload

from app.deps import Db, OwnedStore
from app.errors import AppError, not_found
from app.models import Order, OrderStatus, ReturnRequest, Store
from app.schemas import (
    EraseCustomerIn,
    OrderIn,
    OrderOut,
    ReturnDecisionIn,
    StatusIn,
)
from app.services import orders

router = APIRouter(prefix="/stores/{store_id}/orders", tags=["orders"])


def find(db: Db, store: Store, order_id: str) -> Order:
    order = db.scalar(select(Order).where(Order.id == order_id, Order.store_id == store.id))
    if order is None:
        raise not_found("Order")
    return order


@router.get("", response_model=list[OrderOut])
def list_orders(store: OwnedStore, db: Db, status: OrderStatus | None = None, before: int = 0):
    query = (
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.return_requests))
        .where(Order.store_id == store.id)
        .order_by(Order.number.desc())
        .limit(50)
    )
    if status:
        query = query.where(Order.status == status)
    if before:
        query = query.where(Order.number < before)
    return db.scalars(query).all()


@router.post("", response_model=OrderOut, status_code=201)
def add_order(data: OrderIn, store: OwnedStore, db: Db):
    """For orders that arrive by WhatsApp, phone, Instagram and so on."""
    return orders.place_order(db, store, data, by_merchant=True)


@router.get("/{order_id}", response_model=OrderOut)
def get_order(order_id: str, store: OwnedStore, db: Db):
    return find(db, store, order_id)


@router.post("/{order_id}/status", response_model=OrderOut)
def set_status(order_id: str, data: StatusIn, store: OwnedStore, db: Db):
    return orders.change_status(
        db,
        find(db, store, order_id),
        OrderStatus(data.status),
        courier=data.courier,
        tracking_number=data.tracking_number,
        reason=data.reason,
    )


@router.post("/{order_id}/paid", response_model=OrderOut)
def mark_paid(order_id: str, store: OwnedStore, db: Db):
    order = find(db, store, order_id)
    if order.payment_method != "transfer":
        raise AppError(409, "wrong_status", "Cash orders are marked paid on delivery")
    order.is_paid = True
    db.commit()
    return order


@router.post("/{order_id}/returns/{return_id}", response_model=OrderOut)
def decide_return(order_id: str, return_id: str, data: ReturnDecisionIn, store: OwnedStore, db: Db):
    order = find(db, store, order_id)
    request = db.scalar(
        select(ReturnRequest).where(
            ReturnRequest.id == return_id, ReturnRequest.order_id == order.id
        )
    )
    if request is None:
        raise not_found("Return request")
    orders.decide_return(db, request, data.decision, data.note, data.restock)
    db.refresh(order)
    return order


@router.post("/erase-customer")
def erase_customer(data: EraseCustomerIn, store: OwnedStore, db: Db):
    """Honour a customer's request to be forgotten, keeping the sales figures."""
    mine = (Order.store_id == store.id, Order.phone == data.phone)
    if db.scalar(select(Order.id).where(*mine, Order.status.in_(orders.OPEN_STATUSES))):
        raise AppError(409, "order_open", "This customer still has an order in progress")
    erased = db.execute(
        update(Order)
        .where(*mine)
        .values(customer_name="-", phone="", city="", address="", note="")
        .execution_options(synchronize_session=False)
    )
    db.commit()
    return {"erased_orders": erased.rowcount}
