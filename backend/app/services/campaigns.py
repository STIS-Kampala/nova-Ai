import secrets
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import now
from app.errors import AppError, not_found
from app.models import Campaign, Product, Store


def new_campaign(
    db: Session, store: Store, name: str, product: Product | None, budget: Decimal, days: int
) -> Campaign:
    campaign = Campaign(
        store_id=store.id,
        product_id=product.id if product else None,
        code=secrets.token_hex(4),
        name=name,
        budget=budget,
        days=days,
    )
    db.add(campaign)
    db.commit()
    return campaign


def get_campaign(db: Session, store: Store, campaign_id: str) -> Campaign:
    campaign = db.scalar(
        select(Campaign).where(Campaign.id == campaign_id, Campaign.store_id == store.id)
    )
    if campaign is None:
        raise not_found("Campaign")
    return campaign


def approve_campaign(db: Session, campaign: Campaign) -> None:
    """Approval unlocks the tracking link. The merchant still runs the ads on each platform."""
    if campaign.status != "draft":
        raise AppError(409, "wrong_status", "This campaign was already approved")
    if not campaign.ads:
        raise AppError(409, "not_ready", "Add at least one ad first", ["ads"])
    campaign.status, campaign.approved_at = "approved", now()
    db.commit()
