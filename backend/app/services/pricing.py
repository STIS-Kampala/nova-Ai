"""Price maths. The AI never picks a price: these formulas do, and the merchant confirms."""

from dataclasses import asdict, dataclass
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal

from app.db import CENT
from app.errors import AppError
from app.models import Store


@dataclass
class PriceBreakdown:
    """What happens to the money from one delivered single-item order, on average."""

    price: Decimal
    shipping_paid_by_customer: Decimal
    product_cost: Decimal
    packaging: Decimal
    courier: Decimal
    refusal_loss: Decimal
    collection_fee: Decimal
    profit: Decimal
    margin_percent: Decimal

    def as_dict(self) -> dict:
        return {key: float(value) for key, value in asdict(self).items()}


def _round(value: Decimal) -> Decimal:
    return value.quantize(CENT, ROUND_HALF_UP)


def _customer_shipping(store: Store, price: Decimal) -> Decimal:
    is_free = store.free_shipping_over is not None and price >= store.free_shipping_over
    return Decimal(0) if is_free else store.shipping_fee


def break_down(store: Store, cost: Decimal, price: Decimal) -> PriceBreakdown:
    shipping = _customer_shipping(store, price)
    per_attempt = store.packaging_cost + store.courier_cost
    refused = Decimal(store.expected_refusal_percent) / 100
    # Each delivered order also carries its share of the parcels that came back.
    refusal_loss = per_attempt * refused / (1 - refused)
    fee = (price + shipping) * store.collection_fee_percent / 100
    profit = price + shipping - cost - per_attempt - refusal_loss - fee
    return PriceBreakdown(
        price=_round(price),
        shipping_paid_by_customer=_round(shipping),
        product_cost=_round(cost),
        packaging=_round(store.packaging_cost),
        courier=_round(store.courier_cost),
        refusal_loss=_round(refusal_loss),
        collection_fee=_round(fee),
        profit=_round(profit),
        margin_percent=(profit / price * 100).quantize(Decimal("0.1")) if price else Decimal(0),
    )


def suggest_price(store: Store, cost: Decimal | None, margin_percent: int | None = None):
    """The lowest price, rounded up to 5 EGP, that keeps the target margin."""
    if not cost:
        raise AppError(409, "cost_missing", "Add what the product costs you first")
    margin = store.target_margin_percent if margin_percent is None else margin_percent
    fee = Decimal(store.collection_fee_percent) / 100
    refused = Decimal(store.expected_refusal_percent) / 100
    all_attempts = (store.packaging_cost + store.courier_cost) / (1 - refused)
    keep = 1 - fee - Decimal(margin) / 100

    def price_with(shipping: Decimal) -> Decimal:
        raw = (cost + all_attempts - shipping * (1 - fee)) / keep
        return max((raw / 5).to_integral_value(ROUND_CEILING) * 5, Decimal(5))

    price = price_with(store.shipping_fee)
    if _customer_shipping(store, price) == 0:
        price = price_with(Decimal(0))
    return break_down(store, cost, price)
