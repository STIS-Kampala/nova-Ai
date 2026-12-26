"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { AccountGate, LogoutButton } from "@/components/account-gate";
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, LanguageSwitch, Loading, Logo, PageTitle, Select, TextArea } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { formValues, useAction, useGet, useGovernorates } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { count, egp } from "@/lib/lang";
import type { Offer, Quote } from "@/lib/types";

type Profile = { company: string; governorate: string; phone: string; about: string };

export default function SupplierPage() {
  const lang = useLang();
  return (
    <AccountGate role="supplier">
      <div className="mx-auto max-w-4xl px-5 py-4">
        <header className="mb-8 flex items-center justify-between">
          <Logo href={`/${lang}`} />
          <div className="flex"><LanguageSwitch /><LogoutButton /></div>
        </header>
        <Workspace />
      </div>
    </AccountGate>
  );
}

function Workspace() {
  const t = useT();
  const { data: profile, error, mutate } = useGet<Profile>("/supplier/profile", { shouldRetryOnError: false });
  const isNew = error instanceof ApiError && error.code === "profile_missing";
  if (error && !isNew) return <ErrorNote error={error} />;
  if (!profile && !isNew) return <Loading />;
  if (!profile)
    return (
      <>
        <PageTitle>{t("عرّفنا بشركتك", "Tell us about your company")}</PageTitle>
        <ProfileForm onSaved={() => mutate()} />
      </>
    );
  return (
    <div className="space-y-10">
      <Quotes />
      <Offers />
      <details>
        <summary className="min-h-11 py-2 font-medium">{t("بيانات الشركة", "Company details")}</summary>
        <ProfileForm profile={profile} onSaved={() => mutate()} />
      </details>
    </div>
  );
}

function ProfileForm({ profile, onSaved }: { profile?: Profile; onSaved: () => void }) {
  const t = useT();
  const lang = useLang();
  const places = useGovernorates();
  const { busy, error, run } = useAction();
  return (
    <Card>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const values = formValues(event.currentTarget);
          if (await run("save", () => api("/supplier/profile", "PUT", values))) onSaved();
        }}
      >
        <div className="empty:hidden sm:col-span-2"><ErrorNote error={error} /></div>
        <Field label={t("اسم الشركة", "Company name")}><Input name="company" required maxLength={120} defaultValue={profile?.company} /></Field>
        <Field label={t("الموبايل", "Mobile")} hint={t("بيظهر للتاجر بعد ما ترد على طلبه", "Shown to a merchant after you answer their request")}>
          <Input name="phone" type="tel" dir="ltr" required defaultValue={profile?.phone} />
        </Field>
        <Field label={t("المحافظة", "Governorate")}>
          {/* The key redraws the list once the governorates have loaded, so the saved one is selected. */}
          <Select key={places.length} name="governorate" required defaultValue={profile?.governorate}>
            {places.map((place) => <option key={place.code} value={place.code}>{place[lang]}</option>)}
          </Select>
        </Field>
        <Field label={t("عن الشركة", "About")} className="sm:col-span-2"><TextArea name="about" maxLength={2000} defaultValue={profile?.about} /></Field>
        <div><Button type="submit" busy={busy !== ""}>{t("حفظ", "Save")}</Button></div>
      </form>
    </Card>
  );
}

function Quotes() {
  const t = useT();
  const lang = useLang();
  const { data: quotes, error, mutate } = useGet<Quote[]>("/supplier/quotes", { refreshInterval: 30_000 });
  const status = {
    open: t("مستني سعرك", "Waiting for your price"),
    answered: t("مستني التاجر", "Waiting for the merchant"),
    accepted: t("التاجر وافق", "Accepted"),
    declined: t("التاجر رفض", "Declined"),
  };
  return (
    <section>
      <PageTitle>{t("طلبات الأسعار", "Quote requests")}</PageTitle>
      <ErrorNote error={error} />
      {quotes?.length === 0 && <Empty title={t("لسه مفيش طلبات", "No requests yet")} />}
      <div className="space-y-3">
        {quotes?.map((quote) => (
          <Card key={quote.id}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium">{quote.supplier_product.title} × {count(quote.quantity, lang)}</span>
              <Badge tone={quote.status === "open" ? "wait" : quote.status === "accepted" ? "good" : "plain"}>{status[quote.status]}</Badge>
            </div>
            <p className="text-soft">{quote.store_name} {quote.store_phone && <a dir="ltr" className="underline" href={`tel:${quote.store_phone}`}>{quote.store_phone}</a>}</p>
            {quote.message && <p className="mt-1">{quote.message}</p>}
            {quote.unit_price !== null && <p className="mt-1">{t("سعرك:", "Your price:")} {egp(quote.unit_price, lang)}</p>}
            {quote.status === "open" && <AnswerForm quote={quote} onSent={() => mutate()} />}
          </Card>
        ))}
      </div>
    </section>
  );
}

function AnswerForm({ quote, onSent }: { quote: Quote; onSent: () => void }) {
  const t = useT();
  const { busy, error, run } = useAction();
  return (
    <form
      className="mt-4 grid items-end gap-3 sm:grid-cols-[9rem_9rem_1fr_auto]"
      onSubmit={async (event) => {
        event.preventDefault();
        const values = formValues(event.currentTarget);
        if (await run("answer", () => api(`/supplier/quotes/${quote.id}/answer`, "POST", values))) onSent();
      }}
    >
      <Field label={t("سعر القطعة", "Price each")}><Input name="unit_price" type="number" min={0.01} step="0.01" required dir="ltr" defaultValue={quote.supplier_product.wholesale_price} /></Field>
      <Field label={t("التوريد (يوم)", "Lead time (days)")}><Input name="lead_time_days" type="number" min={0} max={365} required dir="ltr" defaultValue={quote.supplier_product.lead_time_days} /></Field>
      <Field label={t("ملاحظة", "Note")}><Input name="note" maxLength={1000} /></Field>
      <Button type="submit" busy={busy !== ""}>{t("ابعت السعر", "Send price")}</Button>
      <div className="empty:hidden sm:col-span-4"><ErrorNote error={error} /></div>
    </form>
  );
}

function Offers() {
  const t = useT();
  const lang = useLang();
  const { data: offers, error, mutate } = useGet<Offer[]>("/supplier/products");
  const [editing, setEditing] = useState<string | null>(null);
  const done = () => { setEditing(null); mutate(); };
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl">{t("منتجاتك", "Your products")}</h2>
        <Button onClick={() => setEditing("new")}><Plus className="size-4" aria-hidden /> {t("منتج جديد", "New product")}</Button>
      </div>
      <ErrorNote error={error} />
      {editing === "new" && <OfferForm onDone={done} />}
      {offers?.length === 0 && editing !== "new" && <Empty title={t("ضيف أول منتج عشان التجار يلاقوك", "Add a product so merchants can find you")} />}
      <div className="space-y-3">
        {offers?.map((offer) =>
          editing === offer.id ? (
            <OfferForm key={offer.id} offer={offer} onDone={done} />
          ) : (
            <Card key={offer.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium">{offer.title} {!offer.is_active && <Badge>{t("مخفي", "Hidden")}</Badge>}</p>
                <p className="text-soft">{egp(offer.wholesale_price, lang)} · {t("أقل كمية", "Minimum")} {count(offer.min_quantity, lang)} · {t("متاح", "In stock")} {count(offer.stock, lang)}</p>
              </div>
              <Button look="plain" onClick={() => setEditing(offer.id)}>{t("تعديل", "Edit")}</Button>
            </Card>
          ),
        )}
      </div>
    </section>
  );
}

function OfferForm({ offer, onDone }: { offer?: Offer; onDone: () => void }) {
  const t = useT();
  const { busy, error, run } = useAction();
  const number = { type: "number", required: true, dir: "ltr" } as const;
  return (
    <Card className="mb-3">
      <form
        className="grid gap-4 sm:grid-cols-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const { is_active, ...values } = formValues(event.currentTarget);
          const saved = await run("save", () =>
            api(`/supplier/products${offer ? `/${offer.id}` : ""}`, offer ? "PUT" : "POST", { ...values, is_active: is_active === "on" }),
          );
          if (saved) onDone();
        }}
      >
        <div className="empty:hidden sm:col-span-4"><ErrorNote error={error} /></div>
        <Field label={t("اسم المنتج", "Product name")} className="sm:col-span-3"><Input name="title" required maxLength={200} defaultValue={offer?.title} /></Field>
        <Field label={t("القسم", "Category")}><Input name="category" maxLength={80} defaultValue={offer?.category} /></Field>
        <Field label={t("الوصف", "Description")} className="sm:col-span-4"><TextArea name="description" maxLength={3000} defaultValue={offer?.description} /></Field>
        <Field label={t("سعر الجملة", "Wholesale price")}><Input {...number} name="wholesale_price" min={0.01} step="0.01" defaultValue={offer?.wholesale_price} /></Field>
        <Field label={t("أقل كمية", "Minimum quantity")}><Input {...number} name="min_quantity" min={1} defaultValue={offer?.min_quantity ?? 1} /></Field>
        <Field label={t("التوريد (يوم)", "Lead time (days)")}><Input {...number} name="lead_time_days" min={0} max={365} defaultValue={offer?.lead_time_days ?? 3} /></Field>
        <Field label={t("المتاح", "In stock")}><Input {...number} name="stock" min={0} defaultValue={offer?.stock ?? 0} /></Field>
        <label className="inline-flex min-h-11 items-center gap-2 sm:col-span-4">
          <input type="checkbox" name="is_active" className="size-5 accent-nova" defaultChecked={offer?.is_active ?? true} /> {t("ظاهر للتجار", "Visible to merchants")}
        </label>
        <div className="flex gap-2 sm:col-span-4">
          <Button type="submit" busy={busy !== ""}>{t("حفظ", "Save")}</Button>
          <Button look="plain" onClick={onDone}>{t("إلغاء", "Cancel")}</Button>
        </div>
      </form>
    </Card>
  );
}
