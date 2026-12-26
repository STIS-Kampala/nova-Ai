"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { api } from "@/lib/api";
import { textOn } from "@/lib/color";
import { formValues, useAction, useGet } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { ORDER_STATUS } from "@/lib/labels";
import { count, date, egp, pick } from "@/lib/lang";
import type { TrackedOrder } from "@/lib/types";
import { Badge, Button, Card, ErrorNote, Field, LanguageSwitch, Note, Select, TextArea } from "../ui";

export function OrderTracker({ token, initial, isNew }: { token: string; initial: TrackedOrder; isNew: boolean }) {
  const t = useT();
  const lang = useLang();
  const side = lang === "ar" ? 0 : 1;
  const { data, mutate } = useGet<TrackedOrder>(`/track/${token}`, { fallbackData: initial, refreshInterval: 60_000 });
  const order = data!;
  const steps = ["new", "confirmed", "shipped", "delivered"] as const;
  const reached = steps.indexOf(order.status as (typeof steps)[number]);
  const labels = {
    new: t("وصلنا طلبك", "Order received"),
    confirmed: t("اتأكد", "Confirmed"),
    shipped: t("في الطريق", "On its way"),
    delivered: t("اتسلّم", "Delivered"),
  };
  const returnState: Record<string, string> = {
    requested: t("وصلنا طلبك، والمتجر هيرد عليك.", "We have your request. The store will reply."),
    approved: t("المتجر وافق. هيتواصل معاك لاستلام المنتج.", "The store agreed and will contact you to collect the item."),
    rejected: t("المتجر رفض الطلب.", "The store declined the request."),
    completed: t("تم.", "Completed."),
  };

  return (
    <div>
      <header style={{ background: order.store.primary_color, color: textOn(order.store.primary_color) }}>
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-2">
          <Link href={`/${lang}/s/${order.store.slug}`} className="font-display text-xl font-bold">{pick(order.store, "name", lang)}</Link>
          <LanguageSwitch />
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
        {isNew && order.status === "new" && (
          <Note tone="good">{t("شكرًا! طلبك اتسجل. هنكلمك لتأكيده. احتفظ بالصفحة دي لمتابعته.", "Thank you! Your order is in. We will call to confirm it. Keep this page to follow it.")}</Note>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl">{t("طلب", "Order")} #{order.number}</h1>
          <span className="text-soft">{date(order.created_at, lang)}</span>
        </div>
        {reached >= 0 ? (
          <ol className="grid grid-cols-4 gap-2">
            {steps.map((step, index) => (
              <li key={step} aria-current={index === reached ? "step" : undefined} className={index <= reached ? "font-medium" : "text-soft"}>
                <span className={`mb-2 block h-1.5 rounded-full ${index <= reached ? "bg-nova" : "bg-line"}`} />
                <span className="flex items-center gap-1 text-sm sm:text-base">
                  {index <= reached && <Check className="hidden size-4 text-nova sm:block" aria-hidden />} {labels[step]}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p><Badge tone={ORDER_STATUS[order.status].tone}>{ORDER_STATUS[order.status].text[side]}</Badge></p>
        )}
        {order.courier && order.status === "shipped" && (
          <p>{t("شركة الشحن:", "Courier:")} {order.courier}{order.tracking_number && <> · {t("رقم التتبع:", "Tracking number:")} <bdi dir="ltr">{order.tracking_number}</bdi></>}</p>
        )}
        {order.transfer_details && !order.is_paid && reached >= 0 && (
          <Note tone="wait">
            <p className="font-medium">{t(`حوّل ${egp(order.total, lang)} على:`, `Transfer ${egp(order.total, lang)} to:`)}</p>
            <p dir="auto" className="whitespace-pre-wrap">{order.transfer_details}</p>
          </Note>
        )}
        <Card>
          <ul className="space-y-1">
            {order.items.map((item, index) => (
              <li key={index} className="flex justify-between gap-3">
                <span>{pick(item, "title", lang)} × {count(item.quantity, lang)}</span><span>{egp(item.unit_price * item.quantity, lang)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-line pt-3">
            <div className="flex justify-between"><dt>{t("التوصيل", "Delivery")}</dt><dd>{order.shipping_fee ? egp(order.shipping_fee, lang) : t("مجاني", "Free")}</dd></div>
            <div className="flex justify-between text-lg font-semibold"><dt>{t("الإجمالي", "Total")}</dt><dd>{egp(order.total, lang)}</dd></div>
            <div className="flex justify-between"><dt>{t("الدفع", "Payment")}</dt><dd>{order.is_paid ? t("مدفوع", "Paid") : order.payment_method === "cod" ? t("عند الاستلام", "On delivery") : t("في انتظار التحويل", "Waiting for your transfer")}</dd></div>
          </dl>
        </Card>
        {order.return_request && (
          <Note>
            <p className="font-medium">{order.return_request.wants === "refund" ? t("طلب الاسترجاع", "Return request") : t("طلب الاستبدال", "Exchange request")}</p>
            <p>{returnState[order.return_request.status]} {order.return_request.merchant_note}</p>
          </Note>
        )}
        <ReturnForm token={token} order={order} onSent={(next) => mutate(next, { revalidate: false })} />
        {(order.store.phone || order.store.whatsapp) && (
          <p>
            {t("محتاج مساعدة؟", "Need help?")}{" "}
            {order.store.phone && <a dir="ltr" className="underline" href={`tel:${order.store.phone}`}>{order.store.phone}</a>}{" "}
            {order.store.whatsapp && <a className="underline" href={`https://wa.me/2${order.store.whatsapp}`}>{t("واتساب", "WhatsApp")}</a>}
          </p>
        )}
      </main>
    </div>
  );
}

function ReturnForm({ token, order, onSent }: { token: string; order: TrackedOrder; onSent: (next: TrackedOrder) => void }) {
  const t = useT();
  const lang = useLang();
  const { busy, error, run } = useAction();
  const { any_reason, defective } = order.return_deadlines;
  const isPending = ["requested", "approved"].includes(order.return_request?.status ?? "");
  if (!any_reason || !defective || isPending) return null;
  return (
    <details className="rounded-xl border border-line bg-card p-5">
      <summary className="min-h-11 py-2 font-medium">{t("استبدال أو استرجاع", "Exchange or return")}</summary>
      <p className="my-3 text-soft">
        {t(`لأي سبب حتى ${date(any_reason, lang)}. لو المنتج معيب أو غير مطابق حتى ${date(defective, lang)}.`, `For any reason until ${date(any_reason, lang)}. If faulty or not as described, until ${date(defective, lang)}.`)}
      </p>
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const values = formValues(event.currentTarget);
          const next = await run("return", () =>
            api<TrackedOrder>(`/track/${token}/returns`, "POST", { wants: values.wants, reason: values.reason, is_defective: values.problem === "yes" }),
          );
          if (next) onSent(next);
        }}
      >
        <Field label={t("عايز إيه؟", "What would you like?")}>
          <Select name="wants"><option value="refund">{t("أرجّعه وآخد فلوسي", "Return it for a refund")}</option><option value="exchange">{t("أستبدله", "Exchange it")}</option></Select>
        </Field>
        <Field label={t("فيه مشكلة في المنتج؟", "Is something wrong with it?")}>
          <Select name="problem"><option value="no">{t("لا، غيّرت رأيي", "No, I changed my mind")}</option><option value="yes">{t("أيوة، معيب أو غير مطابق للوصف", "Yes, it is faulty or not as described")}</option></Select>
        </Field>
        <Field label={t("التفاصيل", "Details")}><TextArea name="reason" maxLength={500} /></Field>
        <ErrorNote error={error} />
        <Button type="submit" busy={busy !== ""}>{t("ابعت الطلب", "Send request")}</Button>
      </form>
    </details>
  );
}
