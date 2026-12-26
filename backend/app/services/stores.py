import re
import secrets

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import Product, ProductStatus, Store, User

RESERVED_SLUGS = {"api", "login", "signup", "dashboard", "supplier", "s", "track", "new"}


def new_store(db: Session, user: User, name_ar: str, name_en: str) -> Store:
    base = re.sub(r"[^a-z0-9]+", "-", name_en.lower()).strip("-")[:40].strip("-") or "store"
    taken = db.scalar(select(Store.id).where(Store.slug == base))
    slug = f"{base}-{secrets.token_hex(3)}" if taken or base in RESERVED_SLUGS else base
    store = Store(owner_id=user.id, slug=slug, name_ar=name_ar, name_en=name_en or name_ar)
    db.add(store)
    db.commit()
    return store


def missing_for_opening(db: Session, store: Store) -> list[str]:
    published = db.scalar(
        select(func.count())
        .select_from(Product)
        .where(Product.store_id == store.id, Product.status == ProductStatus.PUBLISHED)
    )
    missing = [] if store.phone else ["phone"]
    return missing if published else [*missing, "published_product"]


def open_store(db: Session, store: Store) -> None:
    missing = missing_for_opening(db, store)
    if missing:
        raise AppError(409, "not_ready", "The store is not ready to open", missing)
    store.is_published = True
    db.commit()
