import threading
import uuid
from datetime import timedelta

import pytest
from conftest import Shop
from fastapi.testclient import TestClient

from app.db import now
from app.egypt import normalize_mobile
from app.main import app
from app.models import Order


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("01012345678", "01012345678"),
        ("+20 101 234 5678", "01012345678"),
        ("0020-1112345678", "01112345678"),
        ("٠١٥١٢٣٤٥٦٧٨", "01512345678"),
        ("01312345678", None),
        ("0101234567", None),
        ("0223456789", None),
    ],
)
def test_egyptian_mobile_numbers(raw, expected):
    assert normalize_mobile(raw) == expected


def test_drafts_stay_hidden_until_complete_and_published(shop, shopper):
    draft = shop.draft()
    path = f"{shop.path}/products/{draft['id']}"
    error = shop.fails("POST", f"{path}/publish", 409)
    assert set(error["details"]) == {"title_ar", "description_ar", "price", "photo"}
    shown = shopper.get(f"/api/shop/{shop.slug}").json()["products"]
    assert [p["id"] for p in shown] == [shop.product["id"]]


def test_unconfirmed_specs_block_publishing(shop):
    spec = {"name_ar": "مقاومة الماء", "value_ar": "٥٠ متر", "source": "ai_guess"}
    path = f"{shop.path}/products/{shop.product['id']}"
    unconfirmed = {"attributes": [{**spec, "confirmed": False}]}
    assert shop.fails("PATCH", path, 409, json=unconfirmed)["details"] == ["unconfirmed_specs"]
    assert shop.ok("GET", path)["attributes"] == []
    shop.ok("PATCH", path, json={"attributes": [{**spec, "confirmed": True}]})


def test_shoppers_never_see_costs_or_stock_counts(shop, shopper):
    product = shopper.get(f"/api/shop/{shop.slug}").json()["products"][0]
    assert not {"cost_price", "stock", "notes"} & product.keys()


def test_a_closed_store_is_only_visible_to_its_owner(shop, shopper):
    shop.ok("POST", f"{shop.path}/close")
    assert shopper.get(f"/api/shop/{shop.slug}").status_code == 404
    shop.ok("GET", f"/shop/{shop.slug}")
    shop.fails("POST", f"/shop/{shop.slug}/orders", 409, json=shop.order_body())


def test_totals_come_from_the_server(shop):
    shop.ok(
        "PATCH",
        shop.path,
        json={
            "shipping_fee": 60,
            "shipping_fees_by_governorate": {"aswan": 95.5},
            "free_shipping_over": 1500,
        },
    )
    order = shop.order(quantity=2, price=1, subtotal=1)
    assert (order["subtotal"], order["shipping_fee"], order["total"]) == (1000, 60, 1060)
    assert shop.order(governorate="aswan", phone="01112345678")["total"] == 595.5
    assert shop.order(quantity=3, phone="01212345678")["shipping_fee"] == 0


def test_stock_goes_down_and_comes_back(shop):
    order = shop.order(quantity=3)
    assert shop.stock() == 7
    shop.move(order, "confirmed", "shipped", "refused")
    assert shop.stock() == 10
    shop.move(shop.order(quantity=2), "cancelled")
    assert shop.stock() == 10
    delivered = shop.move(shop.order(quantity=4), "confirmed", "shipped", "delivered")
    assert shop.stock() == 6
    assert delivered["is_paid"]


def test_statuses_cannot_be_skipped_or_repeated(shop):
    order = shop.order()
    path = f"{shop.path}/orders/{order['id']}/status"
    shop.fails("POST", path, 409, json={"status": "delivered"})
    shop.move(order, "cancelled")
    shop.fails("POST", path, 409, json={"status": "cancelled"})
    assert shop.stock() == 10


def test_same_checkout_twice_makes_one_order(shop):
    body = shop.order_body()
    first = shop.ok("POST", f"/shop/{shop.slug}/orders", json=body)
    assert shop.ok("POST", f"/shop/{shop.slug}/orders", json=body) == first
    assert shop.stock() == 9


def test_last_item_is_sold_only_once():
    shop, results = Shop(stock=1), []

    def buy(phone):
        body = shop.order_body(phone=phone)
        response = TestClient(app).post(f"/api/shop/{shop.slug}/orders", json=body)
        results.append(response.status_code)

    threads = [threading.Thread(target=buy, args=(f"0101234567{n}",)) for n in range(6)]
    [thread.start() for thread in threads]
    [thread.join() for thread in threads]
    assert sorted(results) == [201, 409, 409, 409, 409, 409]
    assert shop.stock() == 0


def test_risky_orders_are_flagged(shop):
    shop.move(shop.order(), "confirmed", "shipped", "refused")
    order = shop.order(address="Cairo")
    assert set(order["risk_flags"]) == {"refused_before", "short_address"}
    assert "possible_duplicate" in shop.order()["risk_flags"]
    assert shop.order(phone="01298765432")["risk_flags"] == []


def test_one_number_cannot_flood_a_store(shop):
    for _ in range(5):
        shop.order()
    shop.fails("POST", f"/shop/{shop.slug}/orders", 429, json=shop.order_body())
    shop.ok("POST", f"{shop.path}/orders", json=shop.order_body(channel="whatsapp"))


def test_tracking_page_hides_personal_details(shop, shopper):
    order = shop.order()
    page = shopper.get(f"/api/track/{order['public_token']}")
    assert page.json()["total"] == 560
    for secret in ("Mona", "01012345678", "Abbas"):
        assert secret not in page.text


def test_returns_follow_the_legal_deadlines(shop, db):
    order = shop.order()
    track = f"/track/{order['public_token']}/returns"
    shop.fails("POST", track, 409, json={"wants": "refund"})
    shop.move(order, "confirmed", "shipped", "delivered")

    row = db.get(Order, order["id"])
    row.delivered_at = now() - timedelta(days=20)
    db.commit()
    late = shop.fails("POST", track, 409, json={"wants": "refund"})
    assert late["code"] == "return_too_late"
    shop.ok("POST", track, json={"wants": "refund", "is_defective": True, "reason": "broken"})
    shop.fails("POST", track, 409, json={"wants": "refund", "is_defective": True})

    request = shop.ok("GET", f"{shop.path}/orders/{order['id']}")["return_requests"][0]
    decide = f"{shop.path}/orders/{order['id']}/returns/{request['id']}"
    assert shop.fails("POST", decide, 422, json={"decision": "rejected"})["code"] == "note_missing"
    shop.ok("POST", decide, json={"decision": "approved"})
    done = shop.ok("POST", decide, json={"decision": "completed", "restock": False})
    assert done["status"] == "returned"
    assert shop.stock() == 9


def test_store_return_window_cannot_go_below_the_law(shop):
    shop.fails("PATCH", shop.path, 422, json={"return_window_days": 7})


def test_erasing_a_customer(shop):
    order = shop.order()
    body = {"phone": "01012345678"}
    shop.fails("POST", f"{shop.path}/orders/erase-customer", 409, json=body)
    shop.move(order, "confirmed", "shipped", "delivered")
    erased = shop.ok("POST", f"{shop.path}/orders/erase-customer", json=body)
    assert erased == {"erased_orders": 1}
    left = shop.ok("GET", f"{shop.path}/orders/{order['id']}")
    assert (left["phone"], left["address"], left["total"]) == ("", "", 560)


def test_supplier_offer_to_store_draft(shop):
    from conftest import Account

    supplier = Account("supplier")
    supplier.fails("GET", "/supplier/products", 409)
    profile = {"company": "Delta", "governorate": "giza", "phone": "01122223333"}
    supplier.ok("PUT", "/supplier/profile", json=profile)
    title = f"Leather strap {uuid.uuid4().hex[:6]}"
    offer = supplier.ok(
        "POST",
        "/supplier/products",
        json={"title": title, "wholesale_price": 80, "min_quantity": 10, "stock": 400},
    )
    assert shop.ok("GET", "/market", params={"words": title})[0]["id"] == offer["id"]

    ask = {"supplier_product_id": offer["id"], "quantity": 5}
    shop.fails("POST", f"{shop.path}/quotes", 422, json=ask)
    quote = shop.ok("POST", f"{shop.path}/quotes", json={**ask, "quantity": 50})
    assert quote["supplier_phone"] == ""
    answer = {"unit_price": 72.5, "lead_time_days": 4}
    supplier.ok("POST", f"/supplier/quotes/{quote['id']}/answer", json=answer)
    accepted = shop.ok("POST", f"{shop.path}/quotes/{quote['id']}/accept")
    assert accepted["supplier_phone"] == "01122223333"

    draft = shop.ok("POST", f"{shop.path}/market/{offer['id']}/import")
    assert (draft["status"], draft["cost_price"], draft["supplier_stock"]) == ("draft", 72.5, 400)
