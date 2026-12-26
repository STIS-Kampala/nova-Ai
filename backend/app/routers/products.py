from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, File, UploadFile
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.ai.products import write_listing
from app.ai.studio import fail_stuck_photos, make_photos, start_photos
from app.deps import Db, OwnedProduct, OwnedStore
from app.errors import AppError, not_found
from app.models import Product, ProductImage, ProductStatus, SupplierProduct
from app.schemas import ImageOut, PhotosIn, ProductIn, ProductOut, ProductPatch
from app.services import catalog, media
from app.services.pricing import break_down, suggest_price

router = APIRouter(prefix="/stores/{store_id}", tags=["products"])
NULLABLE = {"cost_price", "price"}


def present(product: Product, supplier_stock: int | None = None) -> ProductOut:
    out = ProductOut.model_validate(product)
    out.missing = catalog.missing_for_publish(product)
    out.supplier_stock = supplier_stock
    return out


@router.get("/products", response_model=list[ProductOut])
def list_products(store: OwnedStore, db: Db):
    products = db.scalars(
        select(Product)
        .options(selectinload(Product.images))
        .where(Product.store_id == store.id)
        .order_by(Product.created_at.desc())
    )
    return [present(product) for product in products]


@router.post("/products", response_model=ProductOut, status_code=201)
def create_product(data: ProductIn, store: OwnedStore, db: Db):
    product = Product(store_id=store.id, **data.model_dump())
    db.add(product)
    db.commit()
    return present(product)


@router.get("/products/{product_id}", response_model=ProductOut)
def get_product(product: OwnedProduct, db: Db):
    fail_stuck_photos(db, product)
    supplied = (
        db.get(SupplierProduct, product.supplier_product_id)
        if product.supplier_product_id
        else None
    )
    return present(product, supplied.stock if supplied and supplied.is_active else None)


@router.patch("/products/{product_id}", response_model=ProductOut)
def update_product(data: ProductPatch, product: OwnedProduct, db: Db):
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is not None or field in NULLABLE:
            setattr(product, field, value)
    if product.status == ProductStatus.PUBLISHED:
        try:
            catalog.ensure_publishable(product)
        except AppError:
            db.rollback()
            raise
    db.commit()
    return present(product)


@router.post("/products/{product_id}/write", response_model=dict)
def write_with_ai(product: OwnedProduct, store: OwnedStore, db: Db):
    draft = write_listing(db, store, product)
    return {
        "product": present(product),
        "identified_as": draft.identified_as,
        "is_certain": draft.is_certain,
        "questions": draft.questions,
    }


@router.post("/products/{product_id}/publish", response_model=ProductOut)
def publish(product: OwnedProduct, db: Db):
    catalog.publish(db, product)
    return present(product)


@router.post("/products/{product_id}/unpublish", response_model=ProductOut)
def unpublish(product: OwnedProduct, db: Db):
    product.status = ProductStatus.DRAFT
    db.commit()
    return present(product)


@router.post("/products/{product_id}/archive", response_model=ProductOut)
def archive(product: OwnedProduct, db: Db):
    product.status = ProductStatus.ARCHIVED
    db.commit()
    return present(product)


@router.get("/products/{product_id}/price")
def price_help(
    product: OwnedProduct,
    store: OwnedStore,
    margin_percent: Annotated[int | None, Field(ge=1, le=80)] = None,
):
    suggestion = suggest_price(store, product.cost_price, margin_percent)
    current = break_down(store, product.cost_price, product.price) if product.price else None
    return {
        "suggested": suggestion.as_dict(),
        "current": current.as_dict() if current else None,
    }


# --- Photos -----------------------------------------------------------------


@router.post("/images", response_model=ImageOut, status_code=201)
def upload_loose_image(store: OwnedStore, db: Db, photo: Annotated[UploadFile, File()]):
    """A photo sent to the assistant before the product exists."""
    return media.save_upload(db, store, None, photo.file.read(media.MAX_UPLOAD_BYTES + 1))


@router.post("/products/{product_id}/images", response_model=ImageOut, status_code=201)
def upload_image(
    product: OwnedProduct, store: OwnedStore, db: Db, photo: Annotated[UploadFile, File()]
):
    return media.save_upload(db, store, product, photo.file.read(media.MAX_UPLOAD_BYTES + 1))


@router.post("/products/{product_id}/studio", response_model=list[ImageOut], status_code=202)
def make_studio_photos(
    data: PhotosIn, product: OwnedProduct, store: OwnedStore, db: Db, background: BackgroundTasks
):
    source, images = start_photos(db, store, product, data.styles, data.source_image_id)
    jobs = [(image.id, source.id) for image in images]
    background.add_task(make_photos, jobs, data.instructions)
    return images


def _image(db: Db, product: Product, image_id: str) -> ProductImage:
    image = next((image for image in product.images if image.id == image_id), None)
    if image is None:
        raise not_found("Photo")
    return image


@router.post("/products/{product_id}/images/{image_id}/approve", response_model=ImageOut)
def approve_image(image_id: str, product: OwnedProduct, db: Db):
    image = _image(db, product, image_id)
    if image.status != "ready":
        raise AppError(409, "not_ready", "This photo is not ready")
    image.is_approved = True
    db.commit()
    return image


@router.delete("/products/{product_id}/images/{image_id}", status_code=204)
def remove_image(image_id: str, product: OwnedProduct, db: Db):
    image = _image(db, product, image_id)
    others = [i for i in product.images if i.id != image.id and i.is_approved]
    if product.status == ProductStatus.PUBLISHED and not others:
        raise AppError(409, "last_photo", "A product on sale needs at least one photo")
    media.delete_image(db, image)
