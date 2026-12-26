import io
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.models import Product, ProductImage, Store
from app.turns import heavy_work

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 25_000_000
SIZES = {"full": 2048, "small": 640}
LARGEST = (SIZES["full"], SIZES["full"])


def image_path(image_id: str, size: str = "full") -> Path:
    return settings.media_dir / f"{image_id}-{size}.jpg"


def write_files(image_id: str, data: bytes) -> None:
    """Re-encode to JPEG. This also drops hidden metadata such as the GPS position."""
    with heavy_work:
        picture = _open_shrunk(data)
        flat = Image.new("RGB", picture.size, "white")
        flat.paste(picture, mask=picture.getchannel("A"))
        settings.media_dir.mkdir(parents=True, exist_ok=True)
        for size, longest_side in SIZES.items():
            flat.thumbnail((longest_side, longest_side))
            flat.save(image_path(image_id, size), "JPEG", quality=88)


def _open_shrunk(data: bytes) -> Image.Image:
    try:
        with Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as source:
            # Reads a large JPEG at a half, a quarter or an eighth of its size, never below
            # LARGEST. The other formats have no such shortcut and always open in full.
            source.draft(None, LARGEST)
            if source.width * source.height > MAX_PIXELS:
                raise AppError(413, "image_too_large", "The photo has too many pixels")
            can_shrink = source.mode in ("RGB", "RGBA", "L", "CMYK")
            picture = source if can_shrink else source.convert("RGBA")
            picture.thumbnail(LARGEST)
            return ImageOps.exif_transpose(picture).convert("RGBA")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise AppError(422, "image_unreadable", "Use a JPEG, PNG or WebP photo") from None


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
