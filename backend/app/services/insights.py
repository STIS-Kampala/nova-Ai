"""Business numbers, all computed here. The AI only puts them into words."""

from collections import defaultdict
from datetime import date, datetime, timedelta
from decimal import Decimal
from statistics import mean, stdev
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.db import now
from app.models import AdSpend, Campaign, Order, OrderStatus, Product, ProductStatus, Store

CAIRO = ZoneInfo("Africa/Cairo")
LOST = {OrderStatus.CANCELLED, OrderStatus.REFUSED, OrderStatus.RETURNED}
HISTORY_DAYS = 56


def cairo_day(moment: datetime) -> date:
    return moment.astimezone(CAIRO).date()


def today() -> date:
    return cairo_day(now())


def start_of(day: date) -> datetime:
    return datetime(day.year, day.month, day.day, tzinfo=CAIRO)


def orders_between(db: Session, store: Store, first: date, last: date) -> list[Order]:
    return list(
        db.scalars(
            select(Order)
            .options(selectinload(Order.items))
            .where(
                Order.store_id == store.id,
                Order.created_at >= start_of(first),
                Order.created_at < start_of(last + timedelta(days=1)),
            )
        )
    )


def order_profit(order: Order) -> Decimal:
    """Profit once the outcome is known; orders still on their way count as zero."""
    handling = order.packaging_cost + order.courier_cost
    if order.status in (OrderStatus.REFUSED, OrderStatus.RETURNED):
        return -handling
    if order.status != OrderStatus.DELIVERED:
        return Decimal(0)
    goods = sum(((i.unit_cost or 0) * i.quantity for i in order.items), Decimal(0))
    return order.total - goods - handling - order.collection_fee


def _spend(db: Session, store: Store, first: date, last: date) -> Decimal:
    return Decimal(
        db.scalar(
            select(func.sum(AdSpend.amount)).where(
                AdSpend.store_id == store.id, AdSpend.day >= first, AdSpend.day <= last
            )
        )
        or 0
    )


def summarize(orders: list[Order], spend: Decimal) -> dict:
    kept = [order for order in orders if order.status not in LOST]
    finished = [o for o in orders if o.status in ("delivered", "refused", "returned")]
    refused = [o for o in orders if o.status == OrderStatus.REFUSED]
    sales = sum((order.subtotal for order in kept), Decimal(0))
    profit = sum((order_profit(order) for order in orders), Decimal(0)) - spend
    return {
        "orders": len(kept),
        "sales": float(sales),
        "average_order": float(round(sales / len(kept), 2)) if kept else 0.0,
        "profit": float(profit),
        "ad_spend": float(spend),
        "refusal_percent": round(len(refused) / len(finished) * 100, 1) if finished else None,
        "items_without_cost": sum(
            1 for o in orders if o.status == "delivered" for i in o.items if i.unit_cost is None
        ),
    }


def product_results(orders: list[Order]) -> list[dict]:
    """Product margin before courier, packaging and ads, which belong to whole orders."""
    rows: dict[str, dict] = {}
    for order in orders:
        if order.status in LOST:
            continue
        for item in order.items:
            row = rows.setdefault(
                item.product_id or item.title_ar,
                {
                    "product_id": item.product_id,
                    "title_ar": item.title_ar,
                    "title_en": item.title_en,
                    "units": 0,
                    "sales": Decimal(0),
                    "gross_profit": Decimal(0),
                    "cost_known": True,
                },
            )
            row["units"] += item.quantity
            row["sales"] += item.unit_price * item.quantity
            row["gross_profit"] += (item.unit_price - (item.unit_cost or 0)) * item.quantity
            row["cost_known"] &= item.unit_cost is not None
    for row in rows.values():
        row["sales"] = float(row["sales"])
        row["gross_profit"] = float(row["gross_profit"]) if row["cost_known"] else None
    return sorted(
        rows.values(),
        key=lambda r: (r["gross_profit"] is not None, r["gross_profit"] or r["sales"]),
        reverse=True,
    )


def sales_change(db: Session, store: Store, current: list[Order], previous: list[Order]) -> dict:
    """Split the change into 'fewer orders' and 'smaller orders', then name the products."""
    now_, before = summarize(current, Decimal(0)), summarize(previous, Decimal(0))
    from_orders = (now_["orders"] - before["orders"]) * before["average_order"]
    total = now_["sales"] - before["sales"]

    sales: dict[str, list] = defaultdict(lambda: [0.0, 0.0, "", ""])
    for index, orders in enumerate((current, previous)):
        for row in product_results(orders):
            entry = sales[row["product_id"] or row["title_ar"]]
            entry[index] = row["sales"]
            entry[2], entry[3] = row["title_ar"], row["title_en"]
    stock = {p.id: p.stock for p in db.scalars(select(Product).where(Product.store_id == store.id))}
    products = [
        {
            "title_ar": title_ar,
            "title_en": title_en,
            "change": round(new - old, 2),
            "out_of_stock": stock.get(key) == 0,
        }
        for key, (new, old, title_ar, title_en) in sales.items()
        if new != old
    ]
    products.sort(key=lambda p: abs(p["change"]), reverse=True)
    return {
        "total": round(total, 2),
        "from_order_count": round(from_orders, 2),
        "from_order_size": round(total - from_orders, 2),
        "products": products[:5],
    }


def forecast(db: Session, store: Store) -> dict:
    """Recent daily average carried forward 30 days, with a range from how much weeks vary."""
    last = today() - timedelta(days=1)
    first = last - timedelta(days=HISTORY_DAYS - 1)
    daily: dict[date, float] = defaultdict(float)
    for order in orders_between(db, store, first, last):
        if order.status not in LOST:
            daily[cairo_day(order.created_at)] += float(order.subtotal)
    if not daily:
        return {"ready": False, "days_of_history": 0, "days_needed": 14}
    history = (last - min(daily)).days + 1
    if history < 14:
        return {"ready": False, "days_of_history": history, "days_needed": 14}

    weeks = [
        sum(daily.get(last - timedelta(days=week * 7 + day), 0.0) for day in range(7))
        for week in range(history // 7)
    ]
    expected = mean(weeks[:4]) / 7 * 30
    # About an 80% range, treating weeks as independent.
    spread = 1.28 * stdev(weeks) * (30 / 7) ** 0.5
    return {
        "ready": True,
        "days_of_history": history,
        "expected": round(expected, 2),
        "low": round(max(expected - spread, 0), 2),
        "high": round(expected + spread, 2),
    }


MIN_DAYS_FOR_PACE = 7


def stock_report(db: Session, store: Store) -> list[dict]:
    last = today()
    sold: dict[str, int] = defaultdict(int)
    for order in orders_between(db, store, last - timedelta(days=27), last):
        if order.status not in LOST:
            for item in order.items:
                sold[item.product_id or ""] += item.quantity
    rows = []
    for product in db.scalars(
        select(Product).where(
            Product.store_id == store.id, Product.status == ProductStatus.PUBLISHED
        )
    ):
        on_sale = max((last - cairo_day(product.published_at)).days, 0) + 1
        # A product on sale for a day or two says nothing yet about its usual pace.
        per_day = sold[product.id] / min(on_sale, 28) if on_sale >= MIN_DAYS_FOR_PACE else 0
        days_left = int(product.stock / per_day) if per_day else None
        rows.append(
            {
                "product_id": product.id,
                "title_ar": product.title_ar,
                "title_en": product.title_en,
                "stock": product.stock,
                "sold_per_day": round(per_day, 2),
                "days_left": days_left,
                "reorder": max(round(per_day * 30) - product.stock, 0),
                "is_low": product.stock <= product.low_stock_at
                or (days_left is not None and days_left < 7),
            }
        )
    return sorted(rows, key=lambda r: (not r["is_low"], r["stock"]))


def campaign_results(db: Session, store: Store) -> list[dict]:
    spend = dict(
        db.execute(
            select(AdSpend.campaign_id, func.sum(AdSpend.amount))
            .where(AdSpend.store_id == store.id)
            .group_by(AdSpend.campaign_id)
        ).all()
    )
    orders = defaultdict(list)
    for order in db.scalars(
        select(Order).where(Order.store_id == store.id, Order.campaign_id.is_not(None))
    ):
        if order.status not in LOST:
            orders[order.campaign_id].append(order)
    results = []
    for campaign in db.scalars(select(Campaign).where(Campaign.store_id == store.id)):
        spent, won = Decimal(spend.get(campaign.id) or 0), orders[campaign.id]
        results.append(
            {
                "campaign_id": campaign.id,
                "name": campaign.name,
                "spend": float(spent),
                "orders": len(won),
                "sales": float(sum((o.subtotal for o in won), Decimal(0))),
                "cost_per_order": float(round(spent / len(won), 2)) if won and spent else None,
            }
        )
    return results


def report(db: Session, store: Store, days: int) -> dict:
    last = today()
    first = last - timedelta(days=days - 1)
    current = orders_between(db, store, first, last)
    previous_last = first - timedelta(days=1)
    previous_first = previous_last - timedelta(days=days - 1)
    previous = orders_between(db, store, previous_first, previous_last)

    daily: dict[date, list] = {first + timedelta(days=n): [Decimal(0), 0] for n in range(days)}
    for order in current:
        if order.status not in LOST:
            entry = daily[cairo_day(order.created_at)]
            entry[0] += order.subtotal
            entry[1] += 1
    return {
        "days": days,
        "current": summarize(current, _spend(db, store, first, last)),
        "previous": summarize(previous, _spend(db, store, previous_first, previous_last)),
        "daily": [
            {"day": day.isoformat(), "sales": float(sales), "orders": count}
            for day, (sales, count) in daily.items()
        ],
        "change": sales_change(db, store, current, previous),
        "products": product_results(current)[:10],
        "campaigns": campaign_results(db, store),
        "stock": stock_report(db, store),
        "forecast": forecast(db, store),
    }
