"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Loading, PageTitle, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { formValues, useAction, useGet, useGovernorates, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { count, days, egp } from "@/lib/lang";
import type { Offer, Product, Quote } from "@/lib/types";

export default function SuppliersPage() {
  const t = useT();
  const path = useStorePath();
  const [query, setQuery] = useState("sort=price");
  const { data: offers, error } = useGet<Offer[]>(`/market?${query}`, { keepPreviousData: true });
  const { data: quotes, mutate } = useGet<Quote[]>(`${path}/quotes`);
  return (
    <>
      <PageTitle>{t("سوق الموردين", "Supplier market")}</PageTitle>
      {quotes && quotes.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg">{t("طلبات الأسعار", "Your quote requests")}</h2>
          <div className="space-y-3">{quotes.map((quote) => <QuoteRow key={quote.id} quote={quote} onChange={() => mutate()} />)}</div>
        </section>
      )}
      <form
        className="mb-6 grid items-end gap-3 sm:grid-cols-[1fr_10rem_12rem_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          const values = Object.entries(formValues(event.currentTarget)).filter(([, value]) => value);
          setQuery(new URLSearchParams(values).toString());
        }}
      >
        <Field label={t("بتدور على إيه؟", "What are you looking for?")}><Input name="words" type="search" /></Field>
        <Field label={t("أقصى سعر", "Highest price")}><Input name="max_price" type="number" min={0} step="0.01" dir="ltr" /></Field>
        <Field label={t("الترتيب", "Order by")}>
          <Select name="sort">
            <option value="price">{t("الأرخص", "Lowest price")}</option>
            <option value="lead_time">{t("الأسرع", "Fastest")}</option>
            <option value="newest">{t("الأحدث", "Newest")}</option>
          </Select>
        </Field>
        <Button type="submit">{t("بحث", "Search")}</Button>
      </form>
      <ErrorNote error={error} />
      {!offers && !error && <Loading />}
      {offers?.length === 0 && <Empty title={t("مفيش عروض مطابقة", "No matching offers")} />}
      <ul className="grid gap-4 lg:grid-cols-2">
        {offers?.map((offer) => <OfferCard key={offer.id} offer={offer} onChange={() => mutate()} />)}
      </ul>
    </>
  );
}

function OfferCard({ offer, onChange }: { offer: Offer; onChange: () => void }) {
  const t = useT();
  const lang = useLang();
  const path = useStorePath();
  const router = useRouter();
  const { storeId } = useParams<{ storeId: string }>();
  const place = useGovernorates().find((item) => item.code === offer.supplier.governorate);
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  return (
    <li className="rounded-xl border border-line bg-card p-5">
      <h3 className="text-lg">{offer.title}</h3>
      <p className="text-soft">{offer.supplier.company} · {place?.[lang]}</p>
      <dl className="my-3 grid grid-cols-2 gap-x-4 sm:grid-cols-4">
        {[
          [t("سعر الجملة", "Wholesale"), egp(offer.wholesale_price, lang)],
          [t("أقل كمية", "Minimum"), count(offer.min_quantity, lang)],
          [t("التوريد", "Lead time"), days(offer.lead_time_days, lang)],
          [t("متاح", "In stock"), count(offer.stock, lang)],
        ].map(([label, value]) => <div key={label}><dt className="text-sm text-soft">{label}</dt><dd className="font-medium">{value}</dd></div>)}
      </dl>
      {offer.description && <p className="mb-3 line-clamp-3">{offer.description}</p>}
      <ErrorNote error={error} />
      {asking ? (
        <form
          className="mt-3 grid items-end gap-3 sm:grid-cols-[8rem_1fr_auto]"
          onSubmit={async (event) => {
            event.preventDefault();
            const values = formValues(event.currentTarget);
            if (await run("quote", () => api(`${path}/quotes`, "POST", { ...values, supplier_product_id: offer.id }))) {
              setAsking(false);
              onChange();
            }
          }}
        >
          <Field label={t("الكمية", "Quantity")}><Input name="quantity" type="number" min={offer.min_quantity} defaultValue={offer.min_quantity} required dir="ltr" /></Field>
          <Field label={t("رسالة", "Message")}><Input name="message" maxLength={1000} /></Field>
          <Button type="submit" busy={busy === "quote"}>{t("إرسال", "Send")}</Button>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => setAsking(true)}>{t("اطلب سعر", "Ask for a quote")}</Button>
          <Button
            look="plain"
            busy={busy === "import"}
            onClick={async () => {
              const product = await run("import", () => api<Product>(`${path}/market/${offer.id}/import`, "POST"));
              if (product) router.push(`/${lang}/dashboard/${storeId}/products/${product.id}`);
            }}
          >
            {t("ضيفه كمسودة", "Add as a draft")}
          </Button>
        </div>
      )}
    </li>
  );
}

function QuoteRow({ quote, onChange }: { quote: Quote; onChange: () => void }) {
  const t = useT();
  const lang = useLang();
  const path = useStorePath();
  const { busy, error, run } = useAction();
  const state = {
    open: t("مستني رد المورد", "Waiting for the supplier"),
    answered: t("مستني قرارك", "Waiting for you"),
    accepted: t("وافقت", "Accepted"),
    declined: t("رفضت", "Declined"),
  }[quote.status];
  const decide = async (decision: string) => {
    if (await run(decision, () => api(`${path}/quotes/${quote.id}/${decision}`, "POST"))) onChange();
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-medium">{quote.supplier_product.title} × {count(quote.quantity, lang)}</span>
        <Badge tone={quote.status === "answered" ? "wait" : quote.status === "accepted" ? "good" : "plain"}>{state}</Badge>
      </div>
      {quote.unit_price !== null && (
        <p className="mt-2">
          {t("السعر للقطعة:", "Price each:")} {egp(quote.unit_price, lang)} · {t("الإجمالي:", "Total:")} {egp(quote.unit_price * quote.quantity, lang)} · {days(quote.lead_time_days ?? 0, lang)}
          {quote.supplier_note && <span className="block text-soft">{quote.supplier_note}</span>}
        </p>
      )}
      <ErrorNote error={error} />
      {quote.status === "answered" && (
        <div className="mt-3 flex gap-2">
          <Button busy={busy === "accept"} onClick={() => decide("accept")}>{t("موافق", "Accept")}</Button>
          <Button look="plain" busy={busy === "decline"} onClick={() => decide("decline")}>{t("رفض", "Decline")}</Button>
        </div>
      )}
      {quote.status === "accepted" && (
        <p className="mt-2">{t("كلّم المورد للدفع والاستلام:", "Contact the supplier for payment and delivery:")} <a dir="ltr" className="text-nova underline" href={`tel:${quote.supplier_phone}`}>{quote.supplier_phone}</a></p>
      )}
    </Card>
  );
}
