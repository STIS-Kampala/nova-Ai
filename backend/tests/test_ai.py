"""Our side of the AI features. These do not show that OpenAI accepts or answers well."""

import base64
import json
import logging

import pytest
from conftest import Account, photo_bytes

from app.ai.store_builder import readable_with_white
from app.config import Settings
from app.models import AssistantMessage, User

LISTING = {
    "identified_as": "Casio watch",
    "is_certain": True,
    "title_ar": "ساعة كاسيو",
    "title_en": "Casio watch",
    "description_ar": "ساعة يد رقمية",
    "description_en": "Digital wrist watch",
    "category": "ساعات",
    "specs": [
        {
            "name_ar": "اللون",
            "name_en": "Colour",
            "value_ar": "أسود",
            "value_en": "Black",
            "source": "photo",
        },
        {
            "name_ar": "مقاومة الماء",
            "name_en": "Water",
            "value_ar": "نعم",
            "value_en": "Yes",
            "source": "ai_guess",
        },
    ],
    "keywords": ["كاسيو"],
    "questions": [],
}


def body(request):
    return json.loads(request.content)


def used(account):
    return account.ok("GET", "/auth/me")["credits_used"]


def test_everything_says_clearly_that_ai_is_off(shop):
    for path, data in [
        ("/stores/build", {"idea": "A shop for watches"}),
        (f"{shop.path}/assistant", {"text": "hello"}),
        (f"{shop.path}/campaigns/draft", {"budget": 100}),
    ]:
        assert shop.fails("POST", path, 503, json=data)["code"] == "ai_not_configured"


def test_bad_key_message_never_reaches_user_or_log(shop, fake_ai, caplog):
    secret = "Incorrect API key provided: abc***xyz"
    fake_ai.replies.append((401, {"error": {"message": secret, "code": "invalid_api_key"}}))
    with caplog.at_level(logging.DEBUG, logger="nova"):
        response = shop.http.post("/api/stores/build", json={"idea": "A shop for watches"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "ai_key_rejected"
    assert "abc***" not in response.text + caplog.text
    assert used(shop) == 0


@pytest.mark.parametrize(
    ("status", "code", "expected"),
    [
        (429, "credit_balance_exhausted", "ai_no_balance"),
        (429, "project_spend_limit_exceeded", "ai_no_balance"),
        (429, "insufficient_quota", "ai_no_balance"),
        (429, "rate_limit_exceeded", "ai_busy"),
        (429, "slow_down", "ai_busy"),
        (500, None, "ai_failed"),
        (400, "moderation_blocked", "ai_refused"),
    ],
)
def test_provider_errors_are_translated(shop, fake_ai, status, code, expected):
    fake_ai.replies.append((status, {"error": {"message": "x", "code": code}}))
    response = shop.http.post("/api/stores/build", json={"idea": "A shop for watches"})
    assert response.json()["error"]["code"] == expected


def test_building_a_store(fake_ai):
    merchant = Account()
    fake_ai.say(
        json.dumps(
            {
                "name_ar": "وقتي",
                "name_en": "Waqty Test",
                "tagline_ar": "ت",
                "tagline_en": "T",
                "about_ar": "ع",
                "about_en": "A",
                "niche": "watches",
                "audience": "18-35",
                "primary_color": "#ffee00",
                "accent_color": "red",
                "categories": [{"ar": "ساعات", "en": "Watches"}],
                "budget_egp": 50000,
                "budget_shares": [
                    {"purpose": "stock", "percent": 60},
                    {"purpose": "ads", "percent": 60},
                ],
                "product_ideas": [],
                "first_steps": ["x"],
            }
        )
    )
    store = merchant.ok("POST", "/stores/build", json={"idea": "Watches, 50,000 EGP"})
    assert not store["is_published"]
    # Shares that add up to 120% must still never exceed the merchant's budget.
    assert [part["amount"] for part in store["launch_plan"]["allocation"]] == [25000, 25000]
    assert store["accent_color"] == "#e0a43b"
    assert used(merchant) == 5
    sent = body(fake_ai.requests[0])
    assert sent["store"] is False
    assert sent["text"]["format"]["strict"] is True
    assert merchant.email not in fake_ai.requests[0].content.decode()


def test_brand_colours_stay_readable():
    assert readable_with_white("#1f4d3f", "#000000") == "#1f4d3f"
    assert readable_with_white("#ffee00", "#000000") != "#ffee00"
    assert readable_with_white("red; }", "#000000") == "#000000"


def test_ai_listing_is_a_draft_with_specs_to_confirm(shop, fake_ai):
    draft = shop.draft(notes="black", cost_price=300)
    shop.add_photo(draft["id"])
    path = f"{shop.path}/products/{draft['id']}"
    fake_ai.say(json.dumps(LISTING))
    result = shop.ok("POST", f"{path}/write")["product"]
    assert result["status"] == "draft"
    assert result["price"] is None
    assert [spec["confirmed"] for spec in result["attributes"]] == [False, False]
    assert "unconfirmed_specs" in result["missing"]
    kinds = [part["type"] for part in body(fake_ai.requests[0])["input"][0]["content"]]
    assert kinds == ["input_text", "input_image"]


def test_ai_cannot_rewrite_a_product_on_sale(shop, fake_ai):
    path = f"{shop.path}/products/{shop.product['id']}/write"
    assert shop.fails("POST", path, 409)["code"] == "unpublish_first"
    assert fake_ai.requests == []


def test_studio_uses_the_real_photo_and_waits_for_approval(shop, shopper, fake_ai):
    path = f"{shop.path}/products/{shop.product['id']}"
    encoded = base64.b64encode(photo_bytes("white")).decode()
    fake_ai.replies.append({"created": 1, "model": "m", "data": [{"b64_json": encoded}]})
    [image] = shop.ok("POST", f"{path}/studio", json={"styles": ["white"]})
    sent = fake_ai.requests[0].content
    assert b"\xff\xd8\xff" in sent and b"Keep the product itself" in sent

    ready = shop.ok("GET", path)["images"][-1]
    assert (ready["status"], ready["is_approved"]) == ("ready", False)
    public = shopper.get(f"/api/shop/{shop.slug}").json()["products"][0]["images"]
    assert image["id"] not in public
    shop.ok("POST", f"{path}/images/{image['id']}/approve")
    assert shopper.get(f"/api/shop/{shop.slug}").json()["products"][0]["images"][0] == image["id"]


def test_failed_photo_is_reported_and_not_charged(shop, fake_ai):
    path = f"{shop.path}/products/{shop.product['id']}"
    fake_ai.replies.append((400, {"error": {"message": "x", "code": "moderation_blocked"}}))
    shop.ok("POST", f"{path}/studio", json={"styles": ["dark"]})
    image = shop.ok("GET", path)["images"][-1]
    assert (image["status"], image["error"]) == ("failed", "ai_refused")
    assert used(shop) == 0


def test_studio_needs_a_real_photo(shop, fake_ai):
    draft = shop.draft()
    path = f"{shop.path}/products/{draft['id']}/studio"
    assert shop.fails("POST", path, 409, json={"styles": ["white"]})["code"] == "photo_needed"


def test_credits_run_out(shop, fake_ai, db):
    user = db.get(User, shop.ok("GET", "/auth/me")["id"])
    user.monthly_ai_credits = 4
    db.commit()
    error = shop.fails("POST", "/stores/build", 402, json={"idea": "A shop for watches"})
    assert error["code"] == "no_credits"
    assert fake_ai.requests == []


def test_assistant_needs_approval_to_change_a_live_price(shop, fake_ai):
    product = shop.product["id"]
    fake_ai.use_tool("request_price", json.dumps({"product_id": product, "price_egp": 450}))
    fake_ai.say("في انتظار موافقتك")
    shop.ok("POST", f"{shop.path}/assistant", json={"text": "make it 450"})
    path = f"{shop.path}/products/{product}"
    assert shop.ok("GET", path)["price"] == 500

    reply = shop.ok("GET", f"{shop.path}/assistant")[-1]
    assert reply["status"] == "done"
    [approval] = reply["approvals"]
    assert approval["payload"]["price"] == 450
    decide = f"{shop.path}/assistant/approvals/{approval['id']}"
    Account().fails("POST", f"{decide}/approve", 404)
    shop.ok("POST", f"{decide}/approve")
    assert shop.ok("GET", path)["price"] == 450
    shop.fails("POST", f"{decide}/approve", 409)


def test_assistant_adds_a_product_with_the_uploaded_photo(shop, fake_ai):
    files = {"photo": ("p.png", photo_bytes(), "image/png")}
    image = shop.ok("POST", f"{shop.path}/images", files=files)
    arguments = {"name": "Casio", "notes": "black", "cost_egp": 300.0, "stock": 4}
    fake_ai.use_tool("create_product", json.dumps(arguments))
    fake_ai.say("تم")
    shop.ok("POST", f"{shop.path}/assistant", json={"text": "add it", "image_id": image["id"]})
    newest = shop.ok("GET", f"{shop.path}/products")[0]
    assert (newest["raw_name"], newest["status"], newest["cost_price"]) == ("Casio", "draft", 300)
    assert newest["images"][0]["id"] == image["id"]
    follow_up = body(fake_ai.requests[1])["input"]
    assert follow_up[-1]["type"] == "function_call_output"
    assert follow_up[-1]["call_id"] == follow_up[-2]["call_id"]


def test_assistant_cannot_reach_another_store(shop, fake_ai):
    from conftest import Shop

    other = Shop()
    arguments = {"product_id": other.product["id"], "price_egp": 1}
    fake_ai.use_tool("request_price", json.dumps(arguments))
    fake_ai.say("not found")
    shop.ok("POST", f"{shop.path}/assistant", json={"text": "x"})
    assert json.loads(body(fake_ai.requests[1])["input"][-1]["output"])["error"] == "not_found"
    assert other.ok("GET", f"{other.path}/products/{other.product['id']}")["price"] == 500


def test_customer_details_are_not_sent_to_the_ai(shop, fake_ai):
    shop.order()
    fake_ai.use_tool("list_orders", json.dumps({"status": "new"}))
    fake_ai.say("واحد")
    shop.ok("POST", f"{shop.path}/assistant", json={"text": "new orders?"})
    sent = b"".join(request.content for request in fake_ai.requests).decode()
    for secret in ("Mona", "01012345678", "Abbas"):
        assert secret not in sent


def test_assistant_failure_is_shown_and_can_be_retried(shop, fake_ai, db):
    fake_ai.replies.append((500, {"error": {"message": "x"}}))
    shop.ok("POST", f"{shop.path}/assistant", json={"text": "hi"})
    reply = shop.ok("GET", f"{shop.path}/assistant")[-1]
    assert (reply["status"], reply["error"]) == ("failed", "ai_failed")
    assert db.get(AssistantMessage, reply["id"]).status == "failed"
    fake_ai.say("أهلا")
    shop.ok("POST", f"{shop.path}/assistant", json={"text": "hi again"})
    assert shop.ok("GET", f"{shop.path}/assistant")[-1]["text"] == "أهلا"


def test_support_only_shows_an_order_with_the_right_phone(shop, shopper, fake_ai):
    order = shop.order()
    chats = f"/api/shop/{shop.slug}/chats"
    for phone in ("01199999999", "01012345678"):
        arguments = {"order_number": order["number"], "phone": phone}
        fake_ai.use_tool("find_order", json.dumps(arguments))
        fake_ai.say("reply")
        assert shopper.post(chats, json={"text": "where is it?"}).status_code == 201
    wrong, right = (json.loads(body(fake_ai.requests[n])["input"][-1]["output"]) for n in (1, 3))
    assert "error" in wrong
    assert right["status"] == "new"
    assert right["tracking_page"] == f"/ar/track/{order['public_token']}"
    assert used(shop) == 0


def test_support_without_ai_waits_for_the_owner(shop, shopper):
    chat = shopper.post(f"/api/shop/{shop.slug}/chats", json={"text": "أهلا"}).json()
    assert chat["waiting_for_owner"]
    shop.ok("POST", f"{shop.path}/chats/{chat['id']}/reply", json={"text": "أهلا بيك"})
    seen = shopper.get(f"/api/shop/{shop.slug}/chats/{chat['id']}").json()
    assert [message["role"] for message in seen["messages"]] == ["customer", "owner"]
    assert shopper.get(f"/api/shop/{shop.slug}/chats/wrong").status_code == 404


def test_campaign_draft_budget_adds_up(shop, fake_ai):
    ad = {"headline": "h", "text": "t", "visual": "v", "budget_percent": 50}
    fake_ai.say(
        json.dumps(
            {
                "name": "حملة",
                "age_from": 18,
                "age_to": 35,
                "gender": "all",
                "interests": [],
                "governorates": [],
                "ads": [{"platform": p, **ad} for p in ("facebook", "instagram")],
                "advice": [],
            }
        )
    )
    draft = {"product_id": shop.product["id"], "budget": 1000}
    campaign = shop.ok("POST", f"{shop.path}/campaigns/draft", json=draft)
    assert campaign["status"] == "draft"
    assert sum(ad["budget_percent"] for ad in campaign["ads"]) == 100


def test_a_password_pasted_as_the_key_is_never_used():
    assert Settings(openai_api_key="my-password-123").openai_api_key == ""
    assert Settings(openai_api_key=" sk-example\n").openai_api_key == "sk-example"
