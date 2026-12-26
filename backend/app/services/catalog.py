from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import now
from app.errors import AppError, not_found
from app.models import Product, ProductStatus, Store


def get_product(db: Session, store: Store, product_id: str) -> Product:
    product = db.scalar(
        select(Product).where(Product.id == product_id, Product.store_id == store.id)
    )
    if product is None:
        raise not_found("Product")
    return product


def missing_for_publish(product: Product) -> list[str]:
    missing = []
    if not product.title_ar.strip():
        missing.append("title_ar")
    if not product.description_ar.strip():
        missing.append("description_ar")
    if not product.price:
        missing.append("price")
    if not any(image.is_approved and image.status == "ready" for image in product.images):
        missing.append("photo")
    if any(not item.get("confirmed") for item in product.attributes):
        missing.append("unconfirmed_specs")
    return missing


def ensure_publishable(product: Product) -> None:
    missing = missing_for_publish(product)
    if missing:
        raise AppError(409, "not_ready", "The product is not ready to publish", missing)


def publish(db: Session, product: Product) -> None:
    ensure_publishable(product)
    product.status = ProductStatus.PUBLISHED
    product.published_at = product.published_at or now()
    db.commit()


def set_price(db: Session, product: Product, price: Decimal) -> None:
    if price <= 0:
        raise AppError(422, "invalid_input", "The price must be above zero")
    product.price = price
    db.commit()
