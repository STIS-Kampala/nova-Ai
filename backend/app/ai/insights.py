from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai.client import write
from app.models import Store

INSTRUCTIONS = """
You are the business analyst of a small online store in Egypt. You get figures the system already
calculated, in EGP. Explain them to the owner in plain words, in the requested language.

- Use only these figures; never compute new totals or state a cause they do not show. When a cause
  is likely but unproven, say what to check.
- With few orders, say the numbers are too small to conclude much.
- Suggest the few actions with the biggest effect first.
"""


class Explanation(BaseModel):
    summary: str = Field(description="2 or 3 sentences")
    reasons: list[str] = Field(description="Up to 4 points on why the numbers moved")
    actions: list[str] = Field(description="Up to 4 concrete next steps")


def explain(db: Session, store: Store, report: dict, language: Literal["ar", "en"]) -> Explanation:
    figures = {key: value for key, value in report.items() if key != "daily"}
    data = {"language": language, "figures": figures}
    return write(db, store.owner_id, store, "insight", INSTRUCTIONS, data, Explanation)
