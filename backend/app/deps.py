from typing import Annotated

from fastapi import Cookie, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError, not_found
from app.models import Product, Store, Supplier, User
from app.security import COOKIE, user_from_token

Db = Annotated[Session, Depends(get_db)]
SessionToken = Annotated[str | None, Cookie(alias=COOKIE)]


def optional_user(db: Db, token: SessionToken = None) -> User | None:
    return user_from_token(db, token)


def current_user(user: Annotated[User | None, Depends(optional_user)]) -> User:
    if user is None:
        raise AppError(401, "login_required", "Please log in")
    return user


OptionalUser = Annotated[User | None, Depends(optional_user)]
CurrentUser = Annotated[User, Depends(current_user)]


def current_merchant(user: CurrentUser) -> User:
    if user.role != "merchant":
        raise AppError(403, "merchants_only", "This needs a merchant account")
    return user


Merchant = Annotated[User, Depends(current_merchant)]


def owned_store(store_id: str, db: Db, user: Merchant) -> Store:
    # A store owned by someone else is reported as missing, so ids cannot be probed.
    store = db.scalar(select(Store).where(Store.id == store_id, Store.owner_id == user.id))
    if store is None:
        raise not_found("Store")
    return store


OwnedStore = Annotated[Store, Depends(owned_store)]


def owned_product(product_id: str, store: OwnedStore, db: Db) -> Product:
    product = db.scalar(
        select(Product).where(Product.id == product_id, Product.store_id == store.id)
    )
    if product is None:
        raise not_found("Product")
    return product


OwnedProduct = Annotated[Product, Depends(owned_product)]


def current_supplier(db: Db, user: CurrentUser) -> Supplier:
    if user.role != "supplier":
        raise AppError(403, "suppliers_only", "This needs a supplier account")
    supplier = db.scalar(select(Supplier).where(Supplier.user_id == user.id))
    if supplier is None:
        raise AppError(409, "profile_missing", "Complete your supplier profile first")
    return supplier


CurrentSupplier = Annotated[Supplier, Depends(current_supplier)]
