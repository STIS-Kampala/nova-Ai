export type Me = {
  id: string;
  email: string;
  name: string;
  role: "merchant" | "supplier";
  ai_ready: boolean;
  credits_used: number;
  credits_limit: number;
};

export type Category = { ar: string; en: string };

export type Store = {
  id: string;
  slug: string;
  is_published: boolean;
  idea: string;
  name_ar: string;
  name_en: string;
  tagline_ar: string;
  tagline_en: string;
  about_ar: string;
  about_en: string;
  niche: string;
  audience: string;
  primary_color: string;
  accent_color: string;
  categories: Category[];
  launch_plan: null | {
    budget: number | null;
    allocation: { purpose: string; amount: number }[];
    product_ideas: { name: string; why: string }[];
    first_steps: string[];
  };
  phone: string;
  whatsapp: string;
  address: string;
  transfer_details: string;
  shipping_fee: number;
  shipping_fees_by_governorate: Record<string, number>;
  free_shipping_over: number | null;
  return_window_days: number;
  courier_cost: number;
  packaging_cost: number;
  collection_fee_percent: number;
  expected_refusal_percent: number;
  target_margin_percent: number;
};

export type Spec = {
  name_ar: string;
  name_en: string;
  value_ar: string;
  value_en: string;
  source: "merchant" | "photo" | "ai_guess";
  confirmed: boolean;
};

export type Photo = {
  id: string;
  kind: "original" | "studio";
  style: string;
  status: "working" | "ready" | "failed";
  error: string;
  is_approved: boolean;
};

export type Product = {
  id: string;
  status: "draft" | "published" | "archived";
  raw_name: string;
  notes: string;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  category: string;
  attributes: Spec[];
  keywords: string[];
  cost_price: number | null;
  price: number | null;
  stock: number;
  low_stock_at: number;
  images: Photo[];
  missing: string[];
  supplier_stock: number | null;
};

export type PriceBreakdown = {
  price: number;
  shipping_paid_by_customer: number;
  product_cost: number;
  packaging: number;
  courier: number;
  refusal_loss: number;
  collection_fee: number;
  profit: number;
  margin_percent: number;
};

export type OrderStatus =
  "new" | "confirmed" | "shipped" | "delivered" | "refused" | "cancelled" | "returned";

export type ReturnRequest = {
  id: string;
  wants: "refund" | "exchange";
  is_defective: boolean;
  reason: string;
  status: "requested" | "approved" | "rejected" | "completed";
  merchant_note: string;
};

export type Order = {
  id: string;
  number: number;
  public_token: string;
  status: OrderStatus;
  channel: string;
  customer_name: string;
  phone: string;
  governorate: string;
  city: string;
  address: string;
  note: string;
  risk_flags: string[];
  payment_method: "cod" | "transfer";
  is_paid: boolean;
  subtotal: number;
  shipping_fee: number;
  total: number;
  courier: string;
  tracking_number: string;
  close_reason: string;
  created_at: string;
  items: { title_ar: string; title_en: string; unit_price: number; quantity: number }[];
  return_requests: ReturnRequest[];
};

export type Ad = {
  platform: "facebook" | "instagram" | "tiktok";
  headline: string;
  text: string;
  visual: string;
  budget_percent: number;
};

export type Campaign = {
  id: string;
  product_id: string | null;
  code: string;
  name: string;
  status: "draft" | "approved";
  budget: number;
  days: number;
  audience: {
    age_from?: number;
    age_to?: number;
    gender?: string;
    interests?: string[];
    governorates?: string[];
    advice?: string[];
  };
  ads: Ad[];
};

export type Summary = {
  orders: number;
  sales: number;
  average_order: number;
  profit: number;
  ad_spend: number;
  refusal_percent: number | null;
  items_without_cost: number;
};

export type Report = {
  current: Summary;
  previous: Summary;
  daily: { day: string; sales: number; orders: number }[];
  change: {
    total: number;
    from_order_count: number;
    from_order_size: number;
    products: { title_ar: string; title_en: string; change: number; out_of_stock: boolean }[];
  };
  products: {
    product_id: string | null;
    title_ar: string;
    title_en: string;
    units: number;
    sales: number;
    gross_profit: number | null;
  }[];
  campaigns: CampaignResult[];
  stock: {
    product_id: string;
    title_ar: string;
    title_en: string;
    stock: number;
    sold_per_day: number;
    days_left: number | null;
    reorder: number;
    is_low: boolean;
  }[];
  forecast: {
    ready: boolean;
    days_of_history: number;
    days_needed?: number;
    expected?: number;
    low?: number;
    high?: number;
  };
};

export type CampaignResult = {
  campaign_id: string;
  name: string;
  spend: number;
  orders: number;
  sales: number;
  cost_per_order: number | null;
};

export type Approval = {
  id: string;
  action: "publish_product" | "change_price" | "change_stock" | "approve_campaign";
  payload: Record<string, string | number>;
  status: "pending" | "approved" | "declined";
};

export type AssistantMessage = {
  id: string;
  role: "merchant" | "assistant";
  text: string;
  image_id: string | null;
  status: "working" | "done" | "failed";
  error: string;
  steps: { tool: string; ok: boolean; product_id?: string; campaign_id?: string }[];
  approvals: Approval[];
};

export type Chat = {
  id: string;
  waiting_for_owner: boolean;
  updated_at?: string;
  messages: {
    id: string;
    role: "customer" | "ai" | "owner";
    text: string;
    product_ids: string[];
    created_at: string;
  }[];
};

export type Offer = {
  id: string;
  title: string;
  description: string;
  category: string;
  wholesale_price: number;
  min_quantity: number;
  lead_time_days: number;
  stock: number;
  is_active: boolean;
  supplier: { id: string; company: string; governorate: string; about: string };
};

export type Quote = {
  id: string;
  quantity: number;
  message: string;
  status: "open" | "answered" | "accepted" | "declined";
  unit_price: number | null;
  lead_time_days: number | null;
  supplier_note: string;
  supplier_product: Offer;
  store_name: string;
  store_phone: string;
  supplier_phone: string;
};

export type Governorate = { code: string; ar: string; en: string };

export type ShopProduct = {
  id: string;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  category: string;
  specs: Omit<Spec, "source" | "confirmed">[];
  price: number;
  in_stock: boolean;
  max_quantity: number;
  images: string[];
};

export type Shop = Pick<
  Store,
  | "slug" | "is_published" | "name_ar" | "name_en" | "tagline_ar" | "tagline_en" | "about_ar"
  | "about_en" | "primary_color" | "accent_color" | "categories" | "phone" | "whatsapp"
  | "address" | "transfer_details" | "return_window_days" | "shipping_fee" | "free_shipping_over"
> & { products: ShopProduct[] };

export type TrackedOrder = {
  number: number;
  status: OrderStatus;
  created_at: string;
  payment_method: "cod" | "transfer";
  is_paid: boolean;
  subtotal: number;
  shipping_fee: number;
  total: number;
  courier: string;
  tracking_number: string;
  items: { title_ar: string; title_en: string; quantity: number; unit_price: number }[];
  return_deadlines: { any_reason: string | null; defective: string | null };
  return_request: null | { status: string; wants: string; merchant_note: string };
  store: Pick<Store, "slug" | "name_ar" | "name_en" | "phone" | "whatsapp" | "primary_color">;
  transfer_details: string;
};
