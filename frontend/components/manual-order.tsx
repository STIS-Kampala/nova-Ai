"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { formValues, useAction, useGet, useGovernorates, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { egp, pick } from "@/lib/lang";
import { CHANNELS } from "@/lib/labels";
import type { Product } from "@/lib/types";
import { Button, Card, ErrorNote, Field, Input, Select, TextArea } from "./ui";

/** Orders that came by WhatsApp, phone or social media, so stock and numbers stay right. */
export function ManualOrder({ onDone }: { onDone: () => void }) {
  const t = useT();
  const lang = useLang();
  const path = useStorePath();
  const places = useGovernorates();
  const { data: products } = useGet<Product[]>(`${path}/products`);
  const { busy, error, run } = useAction();
  const [key] = useState(() => crypto.randomUUID());
  const onSale = products?.filter((product) => product.status === "published") ?? [];

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { product_id, quantity, ...values } = formValues(event.currentTarget);
    const order = await run("add", () =>
      api(`${path}/orders`, "POST", {
        ...values,
        idempotency_key: key,
        items: [{ product_id, quantity: Number(quantity) }],
      }),
    );
    if (order) onDone();
  }

  if (products && !onSale.length)
    return <Card className="mb-6">{t("اعرض منتج للبيع الأول.", "Put a product on sale first.")}</Card>;
  return (
    <Card className="mb-6">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="empty:hidden sm:col-span-2 lg:col-span-3"><ErrorNote error={error} /></div>
        <Field label={t("جه منين؟", "Where did it come from?")}>
          <Select name="channel" defaultValue="whatsapp">
            {Object.entries(CHANNELS).filter(([code]) => code !== "store").map(([code, [ar, en]]) => (
              <option key={code} value={code}>{lang === "ar" ? ar : en}</option>
            ))}
          </Select>
        </Field>
        <Field label={t("المنتج", "Product")}>
          <Select name="product_id" required>
            {onSale.map((product) => (
              <option key={product.id} value={product.id}>
                {pick(product, "title", lang)} ({egp(product.price ?? 0, lang)})
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("العدد", "Quantity")}>
          <Input name="quantity" type="number" min={1} max={20} defaultValue={1} required dir="ltr" />
        </Field>
        <Field label={t("اسم العميل", "Customer name")}><Input name="customer_name" required minLength={2} /></Field>
        <Field label={t("الموبايل", "Mobile")}><Input name="phone" type="tel" required dir="ltr" placeholder="01012345678" /></Field>
        <Field label={t("الدفع", "Payment")}>
          <Select name="payment_method">
            <option value="cod">{t("عند الاستلام", "Cash on delivery")}</option>
            <option value="transfer">{t("تحويل", "Transfer")}</option>
          </Select>
        </Field>
        <Field label={t("المحافظة", "Governorate")}>
          <Select name="governorate" required>
            {places.map((place) => <option key={place.code} value={place.code}>{place[lang]}</option>)}
          </Select>
        </Field>
        <Field label={t("المدينة أو الحي", "City or area")}><Input name="city" required /></Field>
        <Field label={t("العنوان", "Address")}><Input name="address" required minLength={5} /></Field>
        <Field label={t("ملاحظات", "Notes")} className="sm:col-span-2 lg:col-span-3"><TextArea name="note" rows={2} maxLength={500} /></Field>
        <div><Button type="submit" busy={busy !== ""}>{t("سجّل الطلب", "Add order")}</Button></div>
      </form>
    </Card>
  );
}
