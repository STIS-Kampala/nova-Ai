import re
from decimal import Decimal

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai.client import write
from app.models import Store, User
from app.services.stores import new_store

INSTRUCTIONS = """
You set up online stores for merchants in Egypt. From the merchant's idea, design the brand and a
launch plan. Give every customer-facing text in natural Arabic that Egyptians read easily, and in
English. Write the plan in the language the merchant used.

- Invent a short brand name. Do not use an existing brand's name.
- Never promise anything the merchant did not say: no warranty, authenticity, delivery time,
  awards, history or customer numbers.
- The plan must fit the stated budget. If none is stated, leave budget_egp null.
- Colours are #rrggbb. The primary colour is used behind white text.
"""


class Category(BaseModel):
    ar: str
    en: str


class BudgetShare(BaseModel):
    purpose: str
    percent: int


class ProductIdea(BaseModel):
    name: str
    why: str


class StoreDraft(BaseModel):
    name_ar: str
    name_en: str = Field(description="Latin letters; also used in the store's web address")
    tagline_ar: str
    tagline_en: str
    about_ar: str
    about_en: str
    niche: str
    audience: str
    primary_color: str
    accent_color: str
    categories: list[Category] = Field(description="3 to 6 product categories")
    budget_egp: int | None
    budget_shares: list[BudgetShare] = Field(description="Shares adding up to 100")
    product_ideas: list[ProductIdea] = Field(description="Up to 6 product types to start with")
    first_steps: list[str] = Field(description="Up to 6 concrete steps, in order")


def _luminance(color: str) -> float:
    channels = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def readable_with_white(color: str, fallback: str) -> str:
    """Darken until white text on it reaches the 4.5:1 accessibility contrast."""
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        return fallback
    while 1.05 / (_luminance(color) + 0.05) < 4.5:
        color = "#" + "".join(f"{int(int(color[i : i + 2], 16) * 0.9):02x}" for i in (1, 3, 5))
    return color


def split_budget(budget: int | None, shares: list[BudgetShare]) -> list[dict]:
    total = sum(max(share.percent, 0) for share in shares)
    if not budget or not total:
        return []
    return [
        {
            "purpose": share.purpose,
            "amount": int(Decimal(budget) * max(share.percent, 0) / total),
        }
        for share in shares
    ]


def build_store(db: Session, user: User, idea: str) -> Store:
    draft = write(db, user.id, None, "store_builder", INSTRUCTIONS, {"idea": idea}, StoreDraft)
    store = new_store(db, user, draft.name_ar[:80], draft.name_en[:80])
    store.idea = idea
    store.tagline_ar, store.tagline_en = draft.tagline_ar[:200], draft.tagline_en[:200]
    store.about_ar, store.about_en = draft.about_ar[:3000], draft.about_en[:3000]
    store.niche, store.audience = draft.niche[:80], draft.audience[:300]
    store.primary_color = readable_with_white(draft.primary_color, "#1f4d3f")
    store.accent_color = (
        draft.accent_color if re.fullmatch(r"#[0-9a-fA-F]{6}", draft.accent_color) else "#e0a43b"
    )
    store.categories = [{"ar": c.ar[:60], "en": c.en[:60]} for c in draft.categories[:8]]
    store.launch_plan = {
        "budget": draft.budget_egp,
        "allocation": split_budget(draft.budget_egp, draft.budget_shares),
        "product_ideas": [idea.model_dump() for idea in draft.product_ideas[:6]],
        "first_steps": draft.first_steps[:6],
    }
    db.commit()
    return store
