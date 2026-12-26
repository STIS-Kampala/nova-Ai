import io
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.models import Product, ProductImage, Store

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 50_000_000
SIZES = {"full": 2048, "small": 640}


def image_path(image_id: str, size: str = "full") -> Path:
    return settings.media_dir / f"{image_id}-{size}.jpg"


def write_files(image_id: str, data: bytes) -> None:
    """Re-encode to JPEG. This also drops hidden metadata such as the GPS position."""
    try:
        with Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as source:
            if source.width * source.height > MAX_PIXELS:
                raise AppError(413, "image_too_large", "The photo has too many pixels")
            picture = ImageOps.exif_transpose(source).convert("RGBA")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise AppError(422, "image_unreadable", "Use a JPEG, PNG or WebP photo") from None

    flat = Image.new("RGB", picture.size, "white")
    flat.paste(picture, mask=picture.getchannel("A"))
    settings.media_dir.mkdir(parents=True, exist_ok=True)
    for size, longest_side in SIZES.items():
        copy = flat.copy()
        copy.thumbnail((longest_side, longest_side))
        copy.save(image_path(image_id, size), "JPEG", quality=88)


def save_upload(db: Session, store: Store, product: Product | None, data: bytes) -> ProductImage:
    if len(data) > MAX_UPLOAD_BYTES:
        raise AppError(413, "image_too_large", "The photo must be under 10 MB")
    image = ProductImage(
        store_id=store.id,
        product_id=product.id if product else None,
        kind="original",
        is_approved=True,
    )
    db.add(image)
    db.flush()
    write_files(image.id, data)
    db.commit()
    return image


def delete_image(db: Session, image: ProductImage) -> None:
    db.delete(image)
    db.commit()
    for size in SIZES:
        image_path(image.id, size).unlink(missing_ok=True)
