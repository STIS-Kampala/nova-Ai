"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { api } from "@/lib/api";
import { currentCampaign, useCart } from "@/lib/cart";
import { formValues, useAction } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { egp, pick } from "@/lib/lang";
import type { Governorate } from "@/lib/types";
import { Empty, ErrorNote, Field, Input, Picture, Select, TextArea } from "../ui";
import { BRAND_BUTTON } from "./add-to-cart";
import { Quantity } from "./quantity";
import { useShop } from "./shop-context";

type Totals = { subtotal: number; shipping_fee: number; total: number };

export function Checkout({ places }: { places: Governorate[] }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const shop = useShop();
  const cart = useCart(shop.slug);
  const { busy, error, run } = useAction();
  const [governorate, setGovernorate] = useState("");
  const [payment, setPayment] = useState("cod");
  const [sent, setSent] = useState(false);

  const rows = cart.lines.map((line) => ({ line, product: shop.products.find((item) => item.id === line.product_id) }));
  const canBuy = rows.length > 0 && rows.every(({ line, product }) => product && line.quantity <= product.max_quantity);
  // The server works out every price. The browser only shows the answer.
  const { data: totals, error: totalsError } = useSWR<Totals>(
    canBuy ? [cart.key, governorate] : null,
    () => api<Totals>(`/shop/${shop.slug}/totals`, "POST", { items: cart.lines, governorate: governorate || null }),
    { keepPreviousData: true },
  );

  async function order(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const placed = await run("order", () =>
      api<{ token: string }>(`/shop/${shop.slug}/orders`, "POST", {
        ...formValues(event.currentTarget),
        payment_method: payment,
        items: cart.lines,
        idempotency_key: cart.key,
        campaign_code: currentCampaign(shop.slug),
      }),
    );
    if (!placed) return;
    setSent(true);
    router.push(`/${lang}/track/${placed.token}?new=1`);
    cart.clear();
  }

  if (sent) return <p role="status">{t("طلبك اتسجل…", "Your order is in…")}</p>;
  if (!rows.length)
    return (
      <Empty title={t("السلة فاضية", "Your cart is empty")}>
        <Link href={`/${lang}/s/${shop.slug}`} className="underline">{t("شوف المنتجات", "See the products")}</Link>
      </Empty>
    );
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_24rem]">
      <section className="lg:order-2">
        <h1 className="mb-4 text-2xl">{t("سلتك", "Your cart")}</h1>
        <ul className="divide-y divide-line border-y border-line">
          {rows.map(({ line, product }) => (
            <li key={line.product_id} className="flex gap-3 py-4">
              {product && <Picture id={product.images[0]} alt="" className="size-20 rounded-lg" />}
              <div className="min-w-0 flex-1 space-y-2">
                <p>{product ? pick(product, "title", lang) : t("منتج لم يعد معروضًا", "A product no longer for sale")}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {product?.in_stock ? (
                    <Quantity value={line.quantity} max={product.max_quantity} onChange={(value) => cart.set(line.product_id, value)} />
                  ) : (
                    product && <span className="text-bad">{t("نفد المخزون", "Sold out")}</span>
                  )}
                  <button className="min-h-11 px-2 underline" onClick={() => cart.set(line.product_id, 0)}>{t("إزالة", "Remove")}</button>
                </div>
                {product && line.quantity > product.max_quantity && product.in_stock && (
                  <p className="text-bad">{t(`المتاح ${product.max_quantity} فقط`, `Only ${product.max_quantity} available`)}</p>
                )}
              </div>
              {product && <span className="whitespace-nowrap">{egp(product.price * line.quantity, lang)}</span>}
            </li>
          ))}
        </ul>
        {totals && canBuy && (
          <dl className="mt-4 space-y-1" aria-live="polite">
            <div className="flex justify-between"><dt>{t("المنتجات", "Products")}</dt><dd>{egp(totals.subtotal, lang)}</dd></div>
            <div className="flex justify-between">
              <dt>{t("التوصيل", "Delivery")}</dt>
              <dd>{governorate ? (totals.shipping_fee ? egp(totals.shipping_fee, lang) : t("مجاني", "Free")) : t("اختار المحافظة", "Choose a governorate")}</dd>
            </div>
            {governorate && (
              <div className="flex justify-between border-t border-line pt-2 text-lg font-semibold"><dt>{t("الإجمالي", "Total")}</dt><dd>{egp(totals.total, lang)}</dd></div>
            )}
          </dl>
        )}
        <ErrorNote error={totalsError} />
      </section>
      <form onSubmit={order} className="grid content-start gap-4 sm:grid-cols-2">
        <h2 className="text-2xl sm:col-span-2">{t("التوصيل لمين وفين؟", "Who and where to deliver to?")}</h2>
        <Field label={t("الاسم", "Name")}><Input name="customer_name" autoComplete="name" required minLength={2} maxLength={120} /></Field>
        <Field label={t("الموبايل", "Mobile")} hint={t("هنكلمك عليه لتأكيد الطلب", "We will call it to confirm the order")}>
          <Input name="phone" type="tel" autoComplete="tel" required dir="ltr" placeholder="01012345678" />
        </Field>
        <Field label={t("المحافظة", "Governorate")}>
          <Select name="governorate" required value={governorate} onChange={(event) => setGovernorate(event.target.value)}>
            <option value="" disabled>{t("اختار", "Choose")}</option>
            {places.map((place) => <option key={place.code} value={place.code}>{place[lang]}</option>)}
          </Select>
        </Field>
        <Field label={t("المدينة أو الحي", "City or area")}><Input name="city" autoComplete="address-level2" required maxLength={80} /></Field>
        <Field label={t("العنوان", "Address")} hint={t("الشارع، رقم العمارة، الدور والشقة، علامة مميزة", "Street, building, floor and flat, a landmark")} className="sm:col-span-2">
          <TextArea name="address" autoComplete="street-address" required minLength={5} maxLength={300} rows={2} />
        </Field>
        <Field label={t("ملاحظة (اختياري)", "Note (optional)")} className="sm:col-span-2"><Input name="note" maxLength={500} /></Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1 font-medium">{t("الدفع", "Payment")}</legend>
          {[["cod", t("كاش عند الاستلام", "Cash on delivery")], ...(shop.transfer_details ? [["transfer", t("تحويل بنكي أو محفظة", "Bank or wallet transfer")]] : [])].map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2">
              <input type="radio" name="payment" className="size-5" value={value} checked={payment === value} onChange={() => setPayment(value)} /> {label}
            </label>
          ))}
          {payment === "transfer" && <p dir="auto" className="rounded-lg bg-page p-3 whitespace-pre-wrap">{shop.transfer_details}</p>}
        </fieldset>
        <div className="space-y-3 sm:col-span-2">
          <ErrorNote error={error} />
          <button type="submit" className={`${BRAND_BUTTON} w-full`} disabled={!canBuy || busy !== "" || !shop.is_published} aria-busy={busy !== ""}>
            {busy ? t("بنسجل طلبك…", "Placing your order…") : t("أكّد الطلب", "Place order")}
            {totals && governorate && !busy && ` · ${egp(totals.total, lang)}`}
          </button>
          {!shop.is_published && <p className="text-soft">{t("الطلب مقفول في المعاينة.", "Ordering is off in preview.")}</p>}
          <p className="text-sm text-soft">
            {t("بياناتك بتوصل للمتجر لتوصيل الطلب والتواصل معاك بخصوصه.", "Your details go to the store to deliver this order and contact you about it.")}
          </p>
        </div>
      </form>
    </div>
  );
}
