"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, buttonClass, Card, ErrorNote, Field, Input, Loading, PageTitle, Select, TextArea } from "@/components/ui";
import { api } from "@/lib/api";
import { formValues, useAction, useGovernorates, useStore, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import type { Store } from "@/lib/types";

export default function SettingsPage() {
  const { data: store, mutate } = useStore();
  if (!store) return <Loading />;
  return <Settings store={store} onChange={(next) => mutate(next, { revalidate: false })} />;
}

function Settings({ store, onChange }: { store: Store; onChange: (next: Store) => void }) {
  const t = useT();
  const lang = useLang();
  const path = useStorePath();
  const places = useGovernorates();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [fees, setFees] = useState(Object.entries(store.shipping_fees_by_governorate));
  const unused = places.filter((place) => !fees.some(([code]) => code === place.code));

  async function act(name: string, work: () => Promise<Store>) {
    setSaved(false);
    const next = await run(name, work);
    if (next) onChange(next);
    return next;
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { categories, free_shipping_over, ...values } = formValues(event.currentTarget);
    const next = await act("save", () =>
      api<Store>(path, "PATCH", {
        ...values,
        free_shipping_over: free_shipping_over || null,
        shipping_fees_by_governorate: Object.fromEntries(fees),
        categories: categories.split("\n").map((line) => {
          const [ar, en = ""] = line.split("|");
          return { ar: ar.trim(), en: en.trim() };
        }).filter((category) => category.ar),
      }),
    );
    if (next) setSaved(true);
  }
  const number = { type: "number", min: 0, required: true, dir: "ltr" } as const;

  return (
    <>
      <PageTitle
        actions={
          <>
            <a className={buttonClass("plain")} href={`/${lang}/s/${store.slug}`} target="_blank">{store.is_published ? t("شوف المتجر", "View store") : t("معاينة", "Preview")}</a>
            <Button
              look={store.is_published ? "danger" : "main"}
              busy={busy === "open"}
              onClick={() => act("open", () => api(`${path}/${store.is_published ? "close" : "open"}`, "POST"))}
            >
              {store.is_published ? t("اقفل المتجر", "Close store") : t("افتح المتجر", "Open store")}
            </Button>
          </>
        }
      >
        <span className="me-3">{t("الإعدادات", "Settings")}</span>
        <Badge tone={store.is_published ? "good" : "plain"}>{store.is_published ? t("مفتوح", "Open") : t("لم يُفتح بعد", "Not open yet")}</Badge>
      </PageTitle>
      <form onSubmit={save} onChange={() => setSaved(false)} className="space-y-6">
        <ErrorNote error={error} />
        <Card>
          <h2 className="mb-4 text-lg">{t("الهوية", "Identity")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("الاسم بالعربي", "Name in Arabic")}><Input name="name_ar" dir="rtl" required maxLength={80} defaultValue={store.name_ar} /></Field>
            <Field label={t("الاسم بالإنجليزي", "Name in English")}><Input name="name_en" dir="ltr" required maxLength={80} defaultValue={store.name_en} /></Field>
            <Field label={t("جملة تعريفية بالعربي", "Tagline in Arabic")}><Input name="tagline_ar" dir="rtl" maxLength={200} defaultValue={store.tagline_ar} /></Field>
            <Field label={t("جملة تعريفية بالإنجليزي", "Tagline in English")}><Input name="tagline_en" dir="ltr" maxLength={200} defaultValue={store.tagline_en} /></Field>
            <Field label={t("عن المتجر بالعربي", "About, in Arabic")}><TextArea name="about_ar" dir="rtl" rows={4} maxLength={3000} defaultValue={store.about_ar} /></Field>
            <Field label={t("عن المتجر بالإنجليزي", "About, in English")}><TextArea name="about_en" dir="ltr" rows={4} maxLength={3000} defaultValue={store.about_en} /></Field>
            <Field label={t("اللون الأساسي", "Main colour")}><Input name="primary_color" type="color" className="h-11 max-w-24 p-1" defaultValue={store.primary_color} /></Field>
            <Field label={t("اللون الثانوي", "Second colour")}><Input name="accent_color" type="color" className="h-11 max-w-24 p-1" defaultValue={store.accent_color} /></Field>
            <Field label={t("الأقسام", "Categories")} hint={t("قسم في كل سطر: عربي | English", "One per line: Arabic | English")} className="sm:col-span-2">
              <TextArea name="categories" rows={4} dir="rtl" defaultValue={store.categories.map((c) => `${c.ar} | ${c.en}`).join("\n")} />
            </Field>
          </div>
        </Card>
        <Card>
          <h2 className="mb-4 text-lg">{t("التواصل والدفع", "Contact and payment")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("موبايل المتجر", "Store mobile")} hint={t("بيظهر للعملاء", "Customers see this")}><Input name="phone" type="tel" dir="ltr" defaultValue={store.phone} /></Field>
            <Field label={t("واتساب", "WhatsApp")}><Input name="whatsapp" type="tel" dir="ltr" defaultValue={store.whatsapp} /></Field>
            <Field label={t("العنوان", "Address")} className="sm:col-span-2"><Input name="address" maxLength={300} defaultValue={store.address} /></Field>
            <Field
              label={t("بيانات التحويل (اختياري)", "Transfer details (optional)")}
              hint={t("رقم المحفظة أو إنستاباي. لو فاضي، الدفع عند الاستلام بس.", "Wallet or InstaPay. If empty, only cash on delivery is offered.")}
              className="sm:col-span-2"
            >
              <TextArea name="transfer_details" rows={2} maxLength={500} defaultValue={store.transfer_details} />
            </Field>
          </div>
        </Card>
        <Card>
          <h2 className="mb-4 text-lg">{t("الشحن والاسترجاع", "Delivery and returns")}</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("سعر الشحن للعميل", "Delivery fee for customers")}><Input {...number} name="shipping_fee" step="0.01" defaultValue={store.shipping_fee} /></Field>
            <Field label={t("شحن مجاني من", "Free delivery from")} hint={t("سيبه فاضي لو مفيش", "Leave empty for none")}><Input name="free_shipping_over" type="number" min={0} step="0.01" dir="ltr" defaultValue={store.free_shipping_over ?? ""} /></Field>
            <Field label={t("مدة الاسترجاع (يوم)", "Return period (days)")} hint={t("14 يوم على الأقل بالقانون", "At least 14 by law")}><Input {...number} name="return_window_days" min={14} max={90} defaultValue={store.return_window_days} /></Field>
          </div>
          <h3 className="mt-5 mb-2 font-medium">{t("محافظات بسعر مختلف", "Governorates with a different fee")}</h3>
          <ul className="space-y-2">
            {fees.map(([code, fee], index) => {
              const place = places.find((item) => item.code === code)?.[lang] ?? code;
              return (
                <li key={code} className="flex items-center gap-2">
                  <span className="w-36">{place}</span>
                  <Input aria-label={t(`سعر ${place}`, `Fee for ${place}`)} type="number" min={0} step="0.01" dir="ltr" className="max-w-32" value={fee} onChange={(event) => setFees(fees.map((row, i) => (i === index ? [code, Number(event.target.value)] : row)))} />
                  <Button look="quiet" aria-label={t(`حذف ${place}`, `Remove ${place}`)} onClick={() => setFees(fees.filter((_, i) => i !== index))}><Trash2 className="size-4" aria-hidden /></Button>
                </li>
              );
            })}
          </ul>
          <Select
            className="mt-2 max-w-64"
            aria-label={t("ضيف محافظة", "Add a governorate")}
            value=""
            onChange={(event) => setFees([...fees, [event.target.value, store.shipping_fee]])}
          >
            <option value="" disabled>{t("ضيف محافظة…", "Add a governorate…")}</option>
            {unused.map((place) => <option key={place.code} value={place.code}>{place[lang]}</option>)}
          </Select>
        </Card>
        <Card>
          <h2 className="mb-1 text-lg">{t("تكاليفك", "Your costs")}</h2>
          <p className="mb-4 text-soft">{t("بنحسب منها السعر المقترح والربح. القيم المبدئية تقديرية، غيّرها بأرقامك.", "Used for suggested prices and profit. The starting values are guesses; put in your own.")}</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t("شركة الشحن بتاخد (للطلب)", "Courier charges you (per order)")}><Input {...number} name="courier_cost" step="0.01" defaultValue={store.courier_cost} /></Field>
            <Field label={t("التغليف (للطلب)", "Packaging (per order)")}><Input {...number} name="packaging_cost" step="0.01" defaultValue={store.packaging_cost} /></Field>
            <Field label={t("عمولة التحصيل %", "Collection fee %")}><Input {...number} name="collection_fee_percent" max={10} defaultValue={store.collection_fee_percent} /></Field>
            <Field label={t("نسبة الرفض المتوقعة %", "Expected refusals %")}><Input {...number} name="expected_refusal_percent" max={80} defaultValue={store.expected_refusal_percent} /></Field>
            <Field label={t("هامش الربح المطلوب %", "Target margin %")}><Input {...number} name="target_margin_percent" min={1} max={80} defaultValue={store.target_margin_percent} /></Field>
          </div>
        </Card>
        <div className="flex items-center gap-3">
          <Button type="submit" busy={busy === "save"} disabled={busy !== ""}>{t("حفظ", "Save")}</Button>
          <span role="status" className="text-nova">{saved && t("اتحفظ", "Saved")}</span>
        </div>
      </form>
      <EraseCustomer />
    </>
  );
}

function EraseCustomer() {
  const t = useT();
  const path = useStorePath();
  const { busy, error, run } = useAction();
  const [erased, setErased] = useState<number | null>(null);
  return (
    <Card className="mt-10">
      <h2 className="text-lg">{t("امسح بيانات عميل", "Erase a customer's data")}</h2>
      <p className="mb-4 text-soft">
        {t("لما عميل يطلب مسح بياناته. بيمسح الاسم والرقم والعنوان من طلباته المقفولة نهائيًا، والمبيعات تفضل.", "For when a customer asks. Permanently removes the name, number and address from their closed orders. Sales figures stay.")}
      </p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const values = formValues(event.currentTarget);
          if (!window.confirm(t("المسح نهائي. تكمل؟", "This cannot be undone. Continue?"))) return;
          const result = await run("erase", () => api<{ erased_orders: number }>(`${path}/orders/erase-customer`, "POST", values));
          if (result) setErased(result.erased_orders);
        }}
      >
        <Field label={t("موبايل العميل", "Customer's mobile")}><Input name="phone" type="tel" dir="ltr" required /></Field>
        <Button type="submit" look="danger" busy={busy !== ""}>{t("امسح", "Erase")}</Button>
      </form>
      <div className="mt-3" role="status">
        <ErrorNote error={error} />
        {erased !== null && t(`اتمسحت البيانات من ${erased} طلب.`, `Erased from ${erased} orders.`)}
      </div>
    </Card>
  );
}
