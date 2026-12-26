import base64
import binascii
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.ai.client import call, is_configured, user_tag
from app.config import settings
from app.db import SessionLocal, now
from app.errors import AppError
from app.models import Product, ProductImage, Store
from app.services.media import image_path, write_files

log = logging.getLogger("nova.studio")

STYLES = {
    "clean": "Improve this photo only: even lighting, accurate colour, sharp, tidy background.",
    "white": "Place it on a pure white seamless background with a soft shadow, catalogue style.",
    "lifestyle": "Place it in a realistic modern Egyptian home setting with soft daylight.",
    "dark": "Place it on a dark stone surface with dramatic studio side lighting.",
    "outdoor": "Place it outdoors in warm late-afternoon light with a softly blurred background.",
    "poster": "Compose an advertising poster with the product large and plain empty space above "
    "it where text can be added later.",
}
KEEP_REAL = """
The attached photo shows a real product that customers will receive. Keep the product itself
exactly as it is: same shape, proportions, colour, material, markings, logo, text, dial, buttons
and any visible wear. Do not add, remove, repair or upgrade any part, and do not add accessories,
packaging, people, badges or text. Change only the surroundings and lighting.
"""
STUCK_AFTER = timedelta(minutes=10)


def start_photos(
    db: Session,
    store: Store,
    product: Product,
    styles: list[str],
    source_image_id: str | None = None,
) -> tuple[ProductImage, list[ProductImage]]:
    """Create one 'working' row per style. `make_photo` fills each in afterwards."""
    if not is_configured():
        raise AppError(503, "ai_not_configured", "AI is not set up on this server yet")
    unknown = set(styles) - set(STYLES)
    if unknown:
        raise AppError(422, "invalid_input", "Unknown photo style", sorted(unknown))
    originals = [i for i in product.images if i.kind == "original" and i.status == "ready"]
    source = next(
        (i for i in originals if source_image_id is None or i.id == source_image_id), None
    )
    if source is None:
        raise AppError(409, "photo_needed", "Upload a real photo of the product first")
    images = [
        ProductImage(
            store_id=store.id, product_id=product.id, kind="studio", style=style, status="working"
        )
        for style in dict.fromkeys(styles)
    ]
    db.add_all(images)
    db.commit()
    return source, images


def make_photo(image_id: str, source_id: str, instructions: str = "") -> None:
    """Runs after the response is sent, with its own database session."""
    with SessionLocal() as db:
        image = db.get(ProductImage, image_id)
        if image is None:
            return
        store = db.get(Store, image.store_id)
        prompt = f"{KEEP_REAL}\n{STYLES[image.style]}"
        if instructions:
            prompt += f"\nThe merchant's wishes for the surroundings only: {instructions}"
        try:
            source = image_path(source_id).read_bytes()
            result = call(
                db,
                store.owner_id,
                store,
                "photo",
                lambda client: client.images.edit(
                    model=settings.openai_image_model,
                    image=("product.jpg", source, "image/jpeg"),
                    prompt=prompt,
                    size="1024x1536" if image.style == "poster" else "1024x1024",
                    quality=settings.openai_image_quality,
                    output_format="jpeg",
                    safety_identifier=user_tag(store.owner_id),
                ),
            )
            write_files(image_id, base64.b64decode(result.data[0].b64_json))
            status, error = "ready", ""
        except AppError as problem:
            status, error = "failed", problem.code
        except (OSError, TypeError, IndexError, binascii.Error):
            log.exception("Could not save studio photo %s", image_id)
            status, error = "failed", "ai_failed"
        db.execute(
            update(ProductImage)
            .where(ProductImage.id == image_id)
            .values(status=status, error=error)
        )
        db.commit()


def make_photos(jobs: list[tuple[str, str]], instructions: str = "") -> None:
    """Each job is (new image id, original image id). A few run at a time."""
    with ThreadPoolExecutor(max_workers=3) as pool:
        for image_id, source_id in jobs:
            pool.submit(make_photo, image_id, source_id, instructions)


def fail_stuck_photos(db: Session, product: Product) -> None:
    """A server restart loses running jobs; mark them failed so the merchant can retry."""
    stuck = [
        image
        for image in product.images
        if image.status == "working" and image.created_at < now() - STUCK_AFTER
    ]
    for image in stuck:
        image.status, image.error = "failed", "interrupted"
    if stuck:
        db.commit()
