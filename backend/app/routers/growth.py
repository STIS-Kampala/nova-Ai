"""Campaigns, business insights and the merchant's side of support chat."""

from typing import Literal

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.ai.insights import Explanation, explain
from app.ai.marketing import draft_campaign
from app.ai.support import add_message
from app.deps import Db, OwnedStore
from app.models import AdSpend, Campaign, SupportChat
from app.routers.shop import find_chat, present_chat
from app.schemas import CampaignDraftIn, CampaignIn, CampaignOut, CampaignPatch, ChatIn, SpendIn
from app.services import insights
from app.services.campaigns import approve_campaign, get_campaign, new_campaign
from app.services.catalog import get_product

router = APIRouter(prefix="/stores/{store_id}", tags=["growth"])


@router.get("/campaigns", response_model=list[CampaignOut])
def list_campaigns(store: OwnedStore, db: Db):
    return db.scalars(
        select(Campaign).where(Campaign.store_id == store.id).order_by(Campaign.created_at.desc())
    ).all()


@router.post("/campaigns", response_model=CampaignOut, status_code=201)
def create_campaign(data: CampaignIn, store: OwnedStore, db: Db):
    product = get_product(db, store, data.product_id) if data.product_id else None
    return new_campaign(db, store, data.name, product, data.budget, data.days)


@router.post("/campaigns/draft", response_model=CampaignOut, status_code=201)
def create_with_ai(data: CampaignDraftIn, store: OwnedStore, db: Db):
    product = get_product(db, store, data.product_id) if data.product_id else None
    return draft_campaign(db, store, product, data.budget, data.days, data.goal)


@router.patch("/campaigns/{campaign_id}", response_model=CampaignOut)
def update_campaign(campaign_id: str, data: CampaignPatch, store: OwnedStore, db: Db):
    campaign = get_campaign(db, store, campaign_id)
    for field, value in data.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(campaign, field, value)
    db.commit()
    return campaign


@router.post("/campaigns/{campaign_id}/approve", response_model=CampaignOut)
def approve(campaign_id: str, store: OwnedStore, db: Db):
    campaign = get_campaign(db, store, campaign_id)
    approve_campaign(db, campaign)
    return campaign


@router.post("/campaigns/{campaign_id}/spend", status_code=201)
def add_spend(campaign_id: str, data: SpendIn, store: OwnedStore, db: Db):
    campaign = get_campaign(db, store, campaign_id)
    db.add(AdSpend(store_id=store.id, campaign_id=campaign.id, **data.model_dump()))
    db.commit()
    return insights.campaign_results(db, store)


@router.get("/insights")
def get_insights(store: OwnedStore, db: Db, days: Literal["7", "30", "90"] = "30"):
    return insights.report(db, store, int(days))


@router.post("/insights/explain", response_model=Explanation)
def explain_insights(
    store: OwnedStore,
    db: Db,
    days: Literal["7", "30", "90"] = "30",
    language: Literal["ar", "en"] = "ar",
):
    return explain(db, store, insights.report(db, store, int(days)), language)


@router.get("/chats")
def list_chats(store: OwnedStore, db: Db):
    chats = db.scalars(
        select(SupportChat)
        .options(selectinload(SupportChat.messages))
        .where(SupportChat.store_id == store.id)
        .order_by(SupportChat.needs_human.desc(), SupportChat.updated_at.desc())
        .limit(50)
    )
    return [{**present_chat(chat), "updated_at": chat.updated_at} for chat in chats]


@router.post("/chats/{chat_id}/reply")
def reply(chat_id: str, data: ChatIn, store: OwnedStore, db: Db):
    chat = find_chat(db, store, chat_id)
    add_message(db, chat, "owner", data.text)
    db.refresh(chat)
    return present_chat(chat)


@router.post("/chats/{chat_id}/resolve")
def resolve(chat_id: str, store: OwnedStore, db: Db):
    """Hand the conversation back to the AI."""
    chat = find_chat(db, store, chat_id)
    chat.needs_human = False
    db.commit()
    return present_chat(chat)
