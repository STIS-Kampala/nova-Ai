import io

from conftest import Account, photo_bytes
from PIL import Image

from app.config import settings
from app.services.media import image_path


def test_login_logout_and_wrong_password():
    user = Account()
    user.ok("POST", "/auth/logout")
    user.fails("GET", "/auth/me", 401)
    wrong = {"email": user.email, "password": "not the password"}
    assert user.fails("POST", "/auth/login", 401, json=wrong)["code"] == "wrong_login"
    user.ok("POST", "/auth/login", json={"email": user.email.upper(), "password": "long enough"})
    assert user.ok("GET", "/auth/me")["email"] == user.email


def test_password_guessing_is_slowed_down():
    user = Account()
    wrong = {"email": user.email, "password": "not the password"}
    for _ in range(10):
        user.fails("POST", "/auth/login", 401, json=wrong)
    user.fails("POST", "/auth/login", 429, json=wrong)


def test_same_email_cannot_sign_up_twice():
    user = Account()
    body = {"email": user.email.upper(), "name": "X", "password": "long enough"}
    assert user.fails("POST", "/auth/signup", 409, json=body)["code"] == "email_taken"


def test_sign_up_can_be_limited_to_people_with_the_code(shopper, monkeypatch):
    assert shopper.get("/api/auth/signup").json() == {"needs_code": False}
    monkeypatch.setattr(settings, "signup_code", "nile-2026")
    assert shopper.get("/api/auth/signup").json() == {"needs_code": True}

    body = {"email": "invited@example.com", "name": "X", "password": "long enough"}
    for code in ({}, {"code": "guess"}, {"code": "نايل"}):
        refused = shopper.post("/api/auth/signup", json=body | code)
        assert refused.status_code == 403
        assert refused.json()["error"]["code"] == "wrong_signup_code"
    assert shopper.post("/api/auth/signup", json=body | {"code": " nile-2026 "}).status_code == 201


def test_guessing_the_sign_up_code_is_slowed_down(shopper, monkeypatch):
    monkeypatch.setattr(settings, "signup_code", "nile-2026")
    body = {"email": "guesser@example.com", "name": "X", "password": "long enough", "code": "no"}
    answers = [shopper.post("/api/auth/signup", json=body).status_code for _ in range(21)]
    assert answers == [403] * 20 + [429]


def test_login_cookie_only_travels_over_https_where_the_site_does(shopper, monkeypatch):
    login = {"email": Account().email, "password": "long enough"}
    assert "Secure" not in shopper.post("/api/auth/login", json=login).headers["set-cookie"]
    monkeypatch.setattr(settings, "secure_cookies", True)
    assert "Secure" in shopper.post("/api/auth/login", json=login).headers["set-cookie"]


def test_other_merchants_cannot_touch_a_store(shop):
    stranger = Account()
    product = f"{shop.path}/products/{shop.product['id']}"
    order = shop.order()
    for method, path in [
        ("GET", shop.path),
        ("PATCH", shop.path),
        ("GET", f"{shop.path}/orders"),
        ("GET", f"{shop.path}/orders/{order['id']}"),
        ("GET", f"{shop.path}/insights"),
        ("GET", f"{shop.path}/assistant"),
        ("GET", f"{shop.path}/chats"),
        ("PATCH", product),
        ("POST", f"{product}/publish"),
    ]:
        body = {"json": {}} if method == "PATCH" else {}
        stranger.fails(method, path, 404, **body)


def test_a_product_cannot_be_reached_through_another_store(shop):
    stranger = Account()
    own = stranger.ok("POST", "/stores", json={"name_ar": "آخر"})
    stranger.fails("GET", f"/stores/{own['id']}/products/{shop.product['id']}", 404)


def test_suppliers_cannot_open_stores():
    assert Account("supplier").fails("GET", "/stores", 403)["code"] == "merchants_only"


def test_unapproved_and_draft_photos_are_private(shop, shopper):
    draft = shop.draft()
    image = shop.add_photo(draft["id"])
    assert shopper.get(f"/api/media/{image['id']}").status_code == 404
    assert shop.http.get(f"/api/media/{image['id']}").status_code == 200
    public = shop.product["images"][0]["id"]
    assert shopper.get(f"/api/media/{public}?size=small").status_code == 200


def test_uploads_must_be_real_photos(shop):
    path = f"{shop.path}/products/{shop.product['id']}/images"
    fake = {"photo": ("x.jpg", b"<script>alert(1)</script>", "image/jpeg")}
    assert shop.fails("POST", path, 422, files=fake)["code"] == "image_unreadable"
    gif = {"photo": ("x.gif", photo_bytes(format="GIF"), "image/gif")}
    shop.fails("POST", path, 422, files=gif)
    huge = {"photo": ("x.jpg", b"0" * (10 * 1024 * 1024 + 1), "image/jpeg")}
    shop.fails("POST", path, 413, files=huge)


def test_large_phone_photos_are_shrunk_turned_upright_and_stripped(shop):
    """Phones save a photo sideways, with a note on how to turn it and where it was taken."""
    note = Image.Exif()
    note[0x0112] = 6  # shown a quarter turn clockwise
    note.get_ifd(0x8825)[1] = "N"  # position: north
    file = io.BytesIO()
    Image.new("RGB", (8000, 6000), "navy").save(file, "JPEG", exif=note)
    assert b"Exif" in file.getvalue()

    path = f"{shop.path}/products/{shop.product['id']}/images"
    image = shop.ok("POST", path, files={"photo": ("p.jpg", file.getvalue(), "image/jpeg")})
    for size, expected in {"full": (1536, 2048), "small": (480, 640)}.items():
        with Image.open(image_path(image["id"], size)) as saved:
            assert saved.size == expected
            assert not saved.getexif()


def test_photos_that_would_exhaust_the_server_are_refused(shop):
    path = f"{shop.path}/products/{shop.product['id']}/images"
    file = io.BytesIO()
    Image.new("L", (5100, 5000)).save(file, "PNG")
    huge = {"photo": ("x.png", file.getvalue(), "image/png")}
    assert shop.fails("POST", path, 413, files=huge)["code"] == "image_too_large"
