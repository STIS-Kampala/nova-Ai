from datetime import UTC, datetime, timedelta
from decimal import Decimal as D

import pytest

from app.db import now
from app.errors import AppError
from app.models import Order, Product, Store
from app.services.insights import cairo_day
from app.services.pricing import suggest_price


def store(**changes):
    values = {
        "shipping_fee": D(60),
        "free_shipping_over": None,
        "courier_cost": D(60),
        "packaging_cost": D(10),
        "collection_fee_percent": 1,
        "expected_refusal_percent": 25,
        "target_margin_percent": 25,
    }
    return Store(**(values | changes))


def test_price_by_hand():
    # Costs 300 + 70 per attempt / 0.75 delivered = 393.33; minus 60 x 0.99 the customer pays
    # for delivery = 333.93; divided by (1 - 1% - 25%) = 451.26, rounded up to 455.
    result = suggest_price(store(), D(300))
    assert result.price == D(455)
    assert result.refusal_loss == D("23.33")
    assert result.profit == D("116.52")
    assert result.margin_percent >= 25


@pytest.mark.parametrize("cost", [1, 45, 300, 999, 25_000])
@pytest.mark.parametrize("refusals", [0, 25, 60])
@pytest.mark.parametrize("free_over", [None, 0, 400])
def test_suggested_price_always_reaches_the_margin(cost, refusals, free_over):
    settings = store(
        expected_refusal_percent=refusals,
        free_shipping_over=None if free_over is None else D(free_over),
    )
    result = suggest_price(settings, D(cost))
    assert result.margin_percent >= 25
    parts = (
        result.product_cost
        + result.packaging
        + result.courier
        + result.refusal_loss
        + result.collection_fee
        + result.profit
    )
    assert abs(result.price + result.shipping_paid_by_customer - parts) <= D("0.03")


def test_no_price_without_a_cost():
    with pytest.raises(AppError):
        suggest_price(store(), None)


def test_days_follow_cairo_not_utc():
    assert cairo_day(datetime(2026, 1, 1, 22, 30, tzinfo=UTC)).isoformat() == "2026-01-02"
    # Summer time: Cairo is three hours ahead of UTC.
    assert cairo_day(datetime(2026, 7, 1, 21, 30, tzinfo=UTC)).isoformat() == "2026-07-02"


def backdate(db, order, days):
    db.get(Order, order["id"]).created_at = now() - timedelta(days=days)
    db.commit()


def test_report_profit_and_change(shop, db):
    shop.ok("PATCH", shop.path, json={"courier_cost": 50, "packaging_cost": 10})
    phones = iter(f"010{n:08d}" for n in range(100))
    delivered = shop.order(quantity=2, phone=next(phones))
    shop.move(delivered, "confirmed", "shipped", "delivered")
    shop.move(shop.order(phone=next(phones)), "confirmed", "shipped", "refused")
    for _ in range(3):
        backdate(db, shop.order(phone=next(phones)), days=40)

    report = shop.ok("GET", f"{shop.path}/insights?days=30")
    # Delivered: 1060 - 600 goods - 60 handling - 10.60 fee = 389.40. Refused: -60.
    assert report["current"]["profit"] == pytest.approx(329.40)
    assert report["current"]["sales"] == 1000
    assert report["current"]["refusal_percent"] == 50
    assert report["previous"]["sales"] == 1500
    change = report["change"]
    assert change["total"] == -500
    assert change["from_order_count"] + change["from_order_size"] == change["total"]
    assert len(report["daily"]) == 30
    assert sum(day["sales"] for day in report["daily"]) == 1000


def test_forecast_needs_two_weeks_of_history(shop, db):
    backdate(db, shop.order(), days=5)
    forecast = shop.ok("GET", f"{shop.path}/insights")["forecast"]
    assert forecast == {"ready": False, "days_of_history": 5, "days_needed": 14}


def test_forecast_of_steady_sales(shop, db):
    for week in range(4):
        order = shop.order(phone=f"0101234567{week}")
        backdate(db, order, days=week * 7 + 1)
    forecast = shop.ok("GET", f"{shop.path}/insights")["forecast"]
    assert forecast["ready"]
    assert forecast["low"] <= forecast["expected"] <= forecast["high"]
    assert forecast["expected"] == pytest.approx(500 / 7 * 30, abs=0.01)


def test_campaign_cost_per_order(shop):
    campaign = shop.ok(
        "POST", f"{shop.path}/campaigns", json={"name": "Eid", "budget": 1000, "days": 7}
    )
    path = f"{shop.path}/campaigns/{campaign['id']}"
    shop.fails("POST", f"{path}/approve", 409)
    shop.ok("PATCH", path, json={"ads": [{"platform": "facebook", "text": "hi"}]})
    assert shop.ok("POST", f"{path}/approve")["status"] == "approved"
    shop.order(campaign_code=campaign["code"])
    shop.order(campaign_code=campaign["code"], phone="01112345678")
    spend = {"platform": "facebook", "day": cairo_day(now()).isoformat(), "amount": 90}
    [result] = shop.ok("POST", f"{path}/spend", json=spend)
    assert (result["orders"], result["cost_per_order"]) == (2, 45)
    assert shop.ok("GET", f"{shop.path}/insights")["current"]["ad_spend"] == 90


def test_stock_pace_needs_a_week_on_sale(shop, db):
    shop.order(quantity=2)
    row = shop.ok("GET", f"{shop.path}/insights")["stock"][0]
    assert row["days_left"] is None and row["reorder"] == 0

    db.get(Product, shop.product["id"]).published_at = now() - timedelta(days=9)
    db.commit()
    row = shop.ok("GET", f"{shop.path}/insights")["stock"][0]
    # 2 sold in 10 days on sale, 8 left: 40 days of stock, nothing to order yet.
    assert row["days_left"] == 40 and row["reorder"] == 0
