from decimal import Decimal

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.db import now
from app.errors import AppError
from app.models import Approval, Store
from app.services import catalog
from app.services.campaigns import approve_campaign, get_campaign


def _publish(db: Session, store: Store, data: dict) -> None:
    catalog.publish(db, catalog.get_product(db, store, data["product_id"]))


def _price(db: Session, store: Store, data: dict) -> None:
    product = catalog.get_product(db, store, data["product_id"])
    catalog.set_price(db, product, Decimal(str(data["price"])))


def _stock(db: Session, store: Store, data: dict) -> None:
    catalog.get_product(db, store, data["product_id"]).stock = data["stock"]
    db.commit()


def _campaign(db: Session, store: Store, data: dict) -> None:
    approve_campaign(db, get_campaign(db, store, data["campaign_id"]))


ACTIONS = {
    "publish_product": _publish,
    "change_price": _price,
    "change_stock": _stock,
    "approve_campaign": _campaign,
}


def request_approval(
    db: Session, store: Store, message_id: str, action: str, payload: dict
) -> Approval:
    approval = Approval(store_id=store.id, message_id=message_id, action=action, payload=payload)
    db.add(approval)
    db.commit()
    return approval


def decide(db: Session, store: Store, approval: Approval, approve: bool) -> None:
    claimed = db.execute(
        update(Approval)
        .where(Approval.id == approval.id, Approval.status == "pending")
        .values(status="approved" if approve else "declined", decided_at=now())
        .execution_options(synchronize_session=False)
    )
    if claimed.rowcount != 1:
        db.rollback()
        raise AppError(409, "wrong_status", "This was already decided")
    if approve:
        try:
            ACTIONS[approval.action](db, store, approval.payload)
        except AppError:
            db.rollback()
            raise
    db.commit()
    db.refresh(approval)
