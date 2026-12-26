from decimal import Decimal

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai.client import write
from app.models import Campaign, Product, Store
from app.schemas import Platform
from app.services.campaigns import new_campaign

INSTRUCTIONS = """
You plan social media advertising for small online stores in Egypt. Write the ad text in Egyptian
Arabic that sounds like a person, one ad for each of Facebook, Instagram and TikTok.

- Use only the product facts given. Never invent a discount, deadline, scarcity, review, warranty
  or result. Mention cash on delivery, which the store offers.
- For Facebook and Instagram, `visual` says which photo to use and how. For TikTok it is a short
  shot-by-shot video script the merchant can film on a phone with the real product.
- Split the budget by where this audience is likely to buy. Percentages add up to 100.
- `advice` is for the merchant: what to watch and when to stop or increase spending. Do not
  promise results.
"""


class AdDraft(BaseModel):
    platform: Platform
    headline: str
    text: str
    visual: str
    budget_percent: int


class CampaignDraft(BaseModel):
    name: str
    age_from: int
    age_to: int
    gender: str
    interests: list[str]
    governorates: list[str] = Field(description="Where to show the ads first")
    ads: list[AdDraft]
    advice: list[str] = Field(description="Up to 4 short points")


def draft_campaign(
    db: Session, store: Store, product: Product | None, budget: Decimal, days: int, goal: str = ""
) -> Campaign:
    data = {
        "store": store.name_ar,
        "store_audience": store.audience,
        "budget_egp": budget,
        "days": days,
        "merchant_goal": goal,
    }
    if product:
        data["product"] = {
            "title": product.title_ar or product.raw_name,
            "description": product.description_ar,
            "price_egp": product.price,
            "specs": [spec for spec in product.attributes if spec.get("confirmed")],
        }
    draft = write(db, store.owner_id, store, "campaign", INSTRUCTIONS, data, CampaignDraft)
    campaign = new_campaign(db, store, draft.name[:120], product, budget, days)
    campaign.audience = draft.model_dump(
        include={"age_from", "age_to", "gender", "interests", "governorates", "advice"}
    )
    total = sum(max(ad.budget_percent, 0) for ad in draft.ads) or 1
    campaign.ads = [
        {
            "platform": ad.platform,
            "headline": ad.headline[:150],
            "text": ad.text[:2000],
            "visual": ad.visual[:2000],
            "budget_percent": round(max(ad.budget_percent, 0) * 100 / total),
        }
        for ad in draft.ads[:6]
    ]
    db.commit()
    return campaign
