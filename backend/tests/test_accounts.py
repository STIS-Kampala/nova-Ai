from conftest import Account, photo_bytes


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
