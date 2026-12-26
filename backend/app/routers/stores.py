from fastapi import APIRouter
from sqlalchemy import select

from app.ai.store_builder import build_store
from app.deps import Db, Merchant, OwnedStore
from app.models import Store
from app.schemas import StoreIdeaIn, StoreIn, StoreOut, StorePatch
from app.services import stores

router = APIRouter(prefix="/stores", tags=["stores"])
NULLABLE = {"free_shipping_over"}


@router.get("", response_model=list[StoreOut])
def list_stores(user: Merchant, db: Db):
    return db.scalars(
        select(Store).where(Store.owner_id == user.id).order_by(Store.created_at)
    ).all()


@router.post("", response_model=StoreOut, status_code=201)
def create_store(data: StoreIn, user: Merchant, db: Db):
    return stores.new_store(db, user, data.name_ar, data.name_en)


@router.post("/build", response_model=StoreOut, status_code=201)
def create_with_ai(data: StoreIdeaIn, user: Merchant, db: Db):
    return build_store(db, user, data.idea)


@router.get("/{store_id}", response_model=StoreOut)
def get_store(store: OwnedStore):
    return store


@router.patch("/{store_id}", response_model=StoreOut)
def update_store(data: StorePatch, store: OwnedStore, db: Db):
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is None and field not in NULLABLE:
            continue
        if field == "shipping_fees_by_governorate":
            value = {code: float(fee) for code, fee in value.items()}
        setattr(store, field, value)
    db.commit()
    return store


@router.post("/{store_id}/open", response_model=StoreOut)
def open_store(store: OwnedStore, db: Db):
    stores.open_store(db, store)
    return store


@router.post("/{store_id}/close", response_model=StoreOut)
def close_store(store: OwnedStore, db: Db):
    store.is_published = False
    db.commit()
    return store
