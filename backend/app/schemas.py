"""Request and response shapes shared by the routers."""

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    StringConstraints,
)

from app.egypt import GOVERNORATES, normalize_mobile


def _mobile(value: object) -> object:
    if not isinstance(value, str):
        return value
    mobile = normalize_mobile(value)
    if mobile is None:
        raise ValueError("Enter an Egyptian mobile number such as 01012345678")
    return mobile


def _optional_mobile(value: object) -> object:
    return "" if isinstance(value, str) and not value.strip() else _mobile(value)


def _governorate(value: str) -> str:
    if value not in GOVERNORATES:
        raise ValueError("Unknown governorate")
    return value


Egp = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]
EgpIn = Annotated[Decimal, Field(ge=0, le=10_000_000, decimal_places=2)]
Mobile = Annotated[str, BeforeValidator(_mobile)]
OptionalMobile = Annotated[str, BeforeValidator(_optional_mobile)]
Governorate = Annotated[str, AfterValidator(_governorate)]
Color = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]
Platform = Literal["facebook", "instagram", "tiktok"]


def Text(maximum: int, minimum: int = 0):
    return Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=minimum, max_length=maximum)
    ]


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Accounts ---------------------------------------------------------------


class SignupIn(BaseModel):
    email: EmailStr
    name: Text(120, 1)
    password: Annotated[str, Field(min_length=8, max_length=128)]
    role: Literal["merchant", "supplier"] = "merchant"
    code: Text(100) = ""


class LoginIn(BaseModel):
    email: EmailStr
    password: Annotated[str, Field(max_length=128)]


class UserOut(Out):
    id: str
    email: str
    name: str
    role: str


# --- Stores -----------------------------------------------------------------


class CategoryIn(BaseModel):
    ar: Text(60, 1)
    en: Text(60) = ""


class StoreIn(BaseModel):
    name_ar: Text(80, 1)
    name_en: Text(80) = ""


class StoreIdeaIn(BaseModel):
    idea: Text(2000, 10)


class StorePatch(BaseModel):
    name_ar: Text(80, 1) | None = None
    name_en: Text(80, 1) | None = None
    tagline_ar: Text(200) | None = None
    tagline_en: Text(200) | None = None
    about_ar: Text(3000) | None = None
    about_en: Text(3000) | None = None
    primary_color: Color | None = None
    accent_color: Color | None = None
    categories: Annotated[list[CategoryIn], Field(max_length=20)] | None = None
    phone: OptionalMobile | None = None
    whatsapp: OptionalMobile | None = None
    address: Text(300) | None = None
    transfer_details: Text(500) | None = None
    shipping_fee: EgpIn | None = None
    shipping_fees_by_governorate: dict[Governorate, EgpIn] | None = None
    free_shipping_over: EgpIn | None = None
    return_window_days: Annotated[int, Field(ge=14, le=90)] | None = None
    courier_cost: EgpIn | None = None
    packaging_cost: EgpIn | None = None
    collection_fee_percent: Annotated[int, Field(ge=0, le=10)] | None = None
    expected_refusal_percent: Annotated[int, Field(ge=0, le=80)] | None = None
    target_margin_percent: Annotated[int, Field(ge=1, le=80)] | None = None


class StoreOut(Out):
    id: str
    slug: str
    is_published: bool
    idea: str
    name_ar: str
    name_en: str
    tagline_ar: str
    tagline_en: str
    about_ar: str
    about_en: str
    niche: str
    audience: str
    primary_color: str
    accent_color: str
    categories: list
    launch_plan: dict | None
    phone: str
    whatsapp: str
    address: str
    transfer_details: str
    shipping_fee: Egp
    shipping_fees_by_governorate: dict[str, float]
    free_shipping_over: Egp | None
    return_window_days: int
    courier_cost: Egp
    packaging_cost: Egp
    collection_fee_percent: int
    expected_refusal_percent: int
    target_margin_percent: int


# --- Products ---------------------------------------------------------------


class Attribute(BaseModel):
    name_ar: Text(60, 1)
    name_en: Text(60) = ""
    value_ar: Text(200, 1)
    value_en: Text(200) = ""
    source: Literal["merchant", "photo", "ai_guess"] = "merchant"
    confirmed: bool = True


class ProductIn(BaseModel):
    raw_name: Text(200, 1)
    notes: Text(3000) = ""
    cost_price: EgpIn | None = None
    stock: Annotated[int, Field(ge=0, le=1_000_000)] = 0


class ProductPatch(BaseModel):
    raw_name: Text(200, 1) | None = None
    notes: Text(3000) | None = None
    title_ar: Text(200) | None = None
    title_en: Text(200) | None = None
    description_ar: Text(5000) | None = None
    description_en: Text(5000) | None = None
    category: Text(60) | None = None
    attributes: Annotated[list[Attribute], Field(max_length=40)] | None = None
    keywords: Annotated[list[Text(60, 1)], Field(max_length=30)] | None = None
    cost_price: EgpIn | None = None
    price: Annotated[EgpIn, Field(gt=0)] | None = None
    stock: Annotated[int, Field(ge=0, le=1_000_000)] | None = None
    low_stock_at: Annotated[int, Field(ge=0, le=100_000)] | None = None


class ImageOut(Out):
    id: str
    kind: str
    style: str
    status: str
    error: str
    is_approved: bool


class ProductOut(Out):
    id: str
    status: str
    raw_name: str
    notes: str
    title_ar: str
    title_en: str
    description_ar: str
    description_en: str
    category: str
    attributes: list
    keywords: list
    cost_price: Egp | None
    price: Egp | None
    stock: int
    low_stock_at: int
    images: list[ImageOut]
    missing: list[str] = []
    supplier_stock: int | None = None


class PhotosIn(BaseModel):
    source_image_id: str | None = None
    styles: Annotated[list[str], Field(min_length=1, max_length=5)]
    instructions: Text(500) = ""


# --- Shopping and orders ----------------------------------------------------


class CartLine(BaseModel):
    product_id: str
    quantity: Annotated[int, Field(ge=1, le=20)]


class CartIn(BaseModel):
    items: Annotated[list[CartLine], Field(min_length=1, max_length=50)]
    governorate: Governorate | None = None


class OrderIn(BaseModel):
    items: Annotated[list[CartLine], Field(min_length=1, max_length=50)]
    idempotency_key: Annotated[str, Field(min_length=16, max_length=64)]
    customer_name: Text(120, 2)
    phone: Mobile
    governorate: Governorate
    city: Text(80, 1)
    address: Text(300, 5)
    note: Text(500) = ""
    payment_method: Literal["cod", "transfer"] = "cod"
    campaign_code: Text(12) = ""
    channel: Literal["store", "whatsapp", "facebook", "instagram", "tiktok", "phone"] = "store"


class OrderItemOut(Out):
    product_id: str | None
    title_ar: str
    title_en: str
    unit_price: Egp
    quantity: int


class ReturnOut(Out):
    id: str
    wants: str
    is_defective: bool
    reason: str
    status: str
    merchant_note: str
    created_at: datetime


class OrderOut(Out):
    id: str
    number: int
    public_token: str
    status: str
    channel: str
    campaign_id: str | None
    customer_name: str
    phone: str
    governorate: str
    city: str
    address: str
    note: str
    risk_flags: list[str]
    payment_method: str
    is_paid: bool
    subtotal: Egp
    shipping_fee: Egp
    total: Egp
    courier: str
    tracking_number: str
    close_reason: str
    created_at: datetime
    confirmed_at: datetime | None
    shipped_at: datetime | None
    delivered_at: datetime | None
    closed_at: datetime | None
    items: list[OrderItemOut]
    return_requests: list[ReturnOut]


class StatusIn(BaseModel):
    status: Literal["confirmed", "shipped", "delivered", "refused", "cancelled"]
    courier: Text(60) = ""
    tracking_number: Text(60) = ""
    reason: Text(200) = ""


class ReturnIn(BaseModel):
    wants: Literal["refund", "exchange"]
    is_defective: bool = False
    reason: Text(500) = ""


class ReturnDecisionIn(BaseModel):
    decision: Literal["approved", "rejected", "completed"]
    note: Text(500) = ""
    restock: bool = True


class EraseCustomerIn(BaseModel):
    phone: Mobile


# --- Marketing --------------------------------------------------------------


class Ad(BaseModel):
    platform: Platform
    headline: Text(150) = ""
    text: Text(2000) = ""
    visual: Text(2000) = ""
    budget_percent: Annotated[int, Field(ge=0, le=100)] = 0


class CampaignIn(BaseModel):
    name: Text(120, 1)
    product_id: str | None = None
    budget: Annotated[EgpIn, Field(gt=0)]
    days: Annotated[int, Field(ge=1, le=90)]


class CampaignDraftIn(BaseModel):
    product_id: str | None = None
    budget: Annotated[EgpIn, Field(gt=0)]
    days: Annotated[int, Field(ge=1, le=90)] = 7
    goal: Text(500) = ""


class CampaignPatch(BaseModel):
    name: Text(120, 1) | None = None
    budget: Annotated[EgpIn, Field(gt=0)] | None = None
    days: Annotated[int, Field(ge=1, le=90)] | None = None
    ads: Annotated[list[Ad], Field(max_length=12)] | None = None


class CampaignOut(Out):
    id: str
    product_id: str | None
    code: str
    name: str
    status: str
    budget: Egp
    days: int
    audience: dict
    ads: list
    created_at: datetime
    approved_at: datetime | None


class SpendIn(BaseModel):
    platform: Platform
    day: date
    amount: Annotated[EgpIn, Field(gt=0)]


# --- Conversations ----------------------------------------------------------


class ChatIn(BaseModel):
    text: Text(1500, 1)


class AssistantIn(BaseModel):
    text: Text(3000, 1)
    image_id: str | None = None


class ApprovalOut(Out):
    id: str
    action: str
    payload: dict
    status: str


class AssistantMessageOut(Out):
    id: str
    role: str
    text: str
    image_id: str | None
    status: str
    error: str
    steps: list
    created_at: datetime
    approvals: list[ApprovalOut] = []


class SupportMessageOut(Out):
    id: str
    role: str
    text: str
    product_ids: list
    created_at: datetime


# --- Suppliers --------------------------------------------------------------


class SupplierIn(BaseModel):
    company: Text(120, 1)
    governorate: Governorate
    phone: Mobile
    about: Text(2000) = ""


class SupplierOut(Out):
    id: str
    company: str
    governorate: str
    about: str


class SupplierProductIn(BaseModel):
    title: Text(200, 1)
    description: Text(3000) = ""
    category: Text(80) = ""
    wholesale_price: Annotated[EgpIn, Field(gt=0)]
    min_quantity: Annotated[int, Field(ge=1, le=1_000_000)] = 1
    lead_time_days: Annotated[int, Field(ge=0, le=365)] = 3
    stock: Annotated[int, Field(ge=0, le=10_000_000)] = 0
    is_active: bool = True


class SupplierProductOut(Out):
    id: str
    title: str
    description: str
    category: str
    wholesale_price: Egp
    min_quantity: int
    lead_time_days: int
    stock: int
    is_active: bool
    supplier: SupplierOut


class QuoteIn(BaseModel):
    supplier_product_id: str
    quantity: Annotated[int, Field(ge=1, le=1_000_000)]
    message: Text(1000) = ""


class QuoteAnswerIn(BaseModel):
    unit_price: Annotated[EgpIn, Field(gt=0)]
    lead_time_days: Annotated[int, Field(ge=0, le=365)]
    note: Text(1000) = ""


class QuoteOut(Out):
    id: str
    quantity: int
    message: str
    status: str
    unit_price: Egp | None
    lead_time_days: int | None
    supplier_note: str
    created_at: datetime
    supplier_product: SupplierProductOut
    store_name: str = ""
    store_phone: str = ""
    supplier_phone: str = ""
