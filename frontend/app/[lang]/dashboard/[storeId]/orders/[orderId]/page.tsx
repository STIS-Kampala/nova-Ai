"use client";

import { ArrowRight, MessageCircle, Phone, Printer, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Waybill } from "@/components/waybill";
import { Badge, Button, buttonClass, Card, ErrorNote, Field, Input, Loading, Note, PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { formValues, useAction, useGet, useGovernorates, useStore, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { CHANNELS, ORDER_STATUS, RISKS } from "@/lib/labels";
import { count, date, egp, pick } from "@/lib/lang";
import type { Order, ReturnRequest } from "@/lib/types";

export default function OrderPage() {
  const t = useT();
  const lang = useLang();
  const side = lang === "ar" ? 0 : 1;
  const { storeId, orderId } = useParams<{ storeId: string; orderId: string }>();
  const path = `${useStorePath()}/orders/${orderId}`;
  const { data: store } = useStore();
  const { data: order, error: loadError, mutate } = useGet<Order>(path);
  const place = useGovernorates().find((item) => item.code === order?.governorate);
  const { busy, error, run } = useAction();
  const [reasonFor, setReasonFor] = useState<"cancelled" | "refused" | null>(null);

  if (loadError) return <ErrorNote error={loadError} />;
  if (!order || !store) return <Loading />;

  async function act(name: string, url: string, body?: unknown) {
    const next = await run(name, () => api<Order>(`${path}${url}`, "POST", body));
    if (next) {
      await mutate(next, { revalidate: false });
      setReasonFor(null);
    }
  }
  const move = (status: string, extra = {}) => act(status, "/status", { status, ...extra });

  const status = ORDER_STATUS[order.status];
  // Links to the customer are always Arabic; the page itself has a language switch.
  const tracking = typeof window === "undefined" ? "" : `${window.location.origin}/ar/track/${order.public_token}`;
  const message = `أهلا ${order.customer_name}، معاك ${store.name_ar}. بنأكد طلبك رقم ${order.number} بإجمالي ${egp(order.total, "ar")}. ممكن تأكد العنوان: ${order.city}، ${order.address}؟ متابعة الطلب: ${tracking}`;
  const isOpen = ["new", "confirmed", "shipped"].includes(order.status);

  return (
    <>
      <div className="print:hidden">
        <Link href={`/${lang}/dashboard/${storeId}/orders`} className="mb-2 inline-flex min-h-11 items-center gap-1 text-nova hover:underline">
          <ArrowRight className="size-4 ltr:-scale-x-100" aria-hidden /> {t("كل الطلبات", "All orders")}
        </Link>
        <PageTitle
          actions={
            <Button look="plain" onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden /> {t("اطبع البوليصة", "Print waybill")}
            </Button>
          }
        >
          <span className="me-3">{t("طلب", "Order")} #{order.number}</span>
          <Badge tone={status.tone}>{status.text[side]}</Badge>
        </PageTitle>
        <div className="space-y-6">
          <ErrorNote error={error} />
          {isOpen && order.risk_flags.length > 0 && (
            <Note tone="bad">
              <p className="flex items-center gap-2 font-medium">
                <TriangleAlert className="size-5" aria-hidden /> {t("كلّم العميل قبل الشحن", "Call the customer before shipping")}
              </p>
              <ul className="mt-1 list-inside list-disc">
                {order.risk_flags.map((flag) => <li key={flag}>{RISKS[flag]?.[side] ?? flag}</li>)}
              </ul>
            </Note>
          )}
          {isOpen && (
            <Card>
              <h2 className="mb-3 text-lg">{t("الخطوة الجاية", "Next step")}</h2>
              {order.status === "new" && (
                <Button busy={busy === "confirmed"} disabled={busy !== ""} onClick={() => move("confirmed")}>
                  {t("العميل أكّد الطلب", "Customer confirmed")}
                </Button>
              )}
              {order.status === "confirmed" && (
                <form
                  className="grid items-end gap-3 sm:grid-cols-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    move("shipped", formValues(event.currentTarget));
                  }}
                >
                  <Field label={t("شركة الشحن", "Courier")}><Input name="courier" required maxLength={60} /></Field>
                  <Field label={t("رقم التتبع (لو موجود)", "Tracking number (if any)")}><Input name="tracking_number" dir="ltr" maxLength={60} /></Field>
                  <Button type="submit" busy={busy === "shipped"}>{t("اتسلّم لشركة الشحن", "Handed to courier")}</Button>
                </form>
              )}
              {order.status === "shipped" && (
                <Button busy={busy === "delivered"} disabled={busy !== ""} onClick={() => move("delivered")}>
                  {order.payment_method === "cod" ? t("العميل استلم ودفع", "Delivered and paid") : t("العميل استلم", "Delivered")}
                </Button>
              )}
              <div className="mt-3 border-t border-line pt-3">
                {reasonFor ? (
                  <form
                    className="flex flex-wrap items-end gap-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      move(reasonFor, formValues(event.currentTarget));
                    }}
                  >
                    <Field label={t("السبب", "Reason")} className="min-w-60 flex-1"><Input name="reason" autoFocus required maxLength={200} /></Field>
                    <Button type="submit" look="danger" busy={busy === reasonFor}>
                      {reasonFor === "refused" ? t("سجّل الرفض", "Record refusal") : t("إلغاء الطلب", "Cancel order")}
                    </Button>
                    <Button look="plain" onClick={() => setReasonFor(null)}>{t("رجوع", "Back")}</Button>
                  </form>
                ) : (
                  <Button look="danger" onClick={() => setReasonFor(order.status === "shipped" ? "refused" : "cancelled")}>
                    {order.status === "shipped" ? t("العميل رفض الاستلام", "Customer refused delivery") : t("إلغاء الطلب", "Cancel order")}
                  </Button>
                )}
              </div>
            </Card>
          )}
          {order.return_requests.map((request) => (
            <ReturnCard key={request.id} request={request} busy={busy} onDecide={(body) => act("return", `/returns/${request.id}`, body)} />
          ))}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 text-lg">{t("العميل", "Customer")}</h2>
              <address className="space-y-1 not-italic">
                <p className="font-medium">{order.customer_name}</p>
                <p><bdi dir="ltr">{order.phone}</bdi></p>
                <p>{[place?.[lang], order.city, order.address].filter(Boolean).join(t("، ", ", "))}</p>
                {order.note && <p className="text-soft">{order.note}</p>}
              </address>
              {order.phone && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <a className={buttonClass("plain")} href={`tel:${order.phone}`}><Phone className="size-4" aria-hidden /> {t("اتصل", "Call")}</a>
                  <a className={buttonClass("plain")} href={`https://wa.me/2${order.phone}${order.status === "new" ? `?text=${encodeURIComponent(message)}` : ""}`} target="_blank" rel="noreferrer">
                    <MessageCircle className="size-4" aria-hidden /> {order.status === "new" ? t("أكّد على واتساب", "Confirm on WhatsApp") : t("واتساب", "WhatsApp")}
                  </a>
                </div>
              )}
            </Card>
            <Card>
              <h2 className="mb-3 text-lg">{t("الطلب", "Order")}</h2>
              <ul className="space-y-1">
                {order.items.map((item, index) => (
                  <li key={index} className="flex justify-between gap-3">
                    <span>{pick(item, "title", lang)} × {count(item.quantity, lang)}</span>
                    <span className="tabular-nums">{egp(item.unit_price * item.quantity, lang)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 space-y-1 border-t border-line pt-3">
                <div className="flex justify-between"><dt>{t("الشحن", "Delivery")}</dt><dd>{egp(order.shipping_fee, lang)}</dd></div>
                <div className="flex justify-between font-semibold"><dt>{t("الإجمالي", "Total")}</dt><dd>{egp(order.total, lang)}</dd></div>
                <div className="flex justify-between">
                  <dt>{t("الدفع", "Payment")}</dt>
                  <dd>
                    {order.payment_method === "cod" ? t("عند الاستلام", "Cash on delivery") : t("تحويل", "Transfer")}{" · "}
                    {order.is_paid ? t("مدفوع", "Paid") : t("غير مدفوع", "Not paid")}
                  </dd>
                </div>
                <div className="flex justify-between"><dt>{t("المصدر", "Source")}</dt><dd>{CHANNELS[order.channel]?.[side]}</dd></div>
                <div className="flex justify-between"><dt>{t("التاريخ", "Placed")}</dt><dd>{date(order.created_at, lang, true)}</dd></div>
                {order.courier && <div className="flex justify-between"><dt>{t("الشحن مع", "Courier")}</dt><dd>{order.courier} {order.tracking_number}</dd></div>}
                {order.close_reason && <div className="flex justify-between gap-3"><dt>{t("السبب", "Reason")}</dt><dd>{order.close_reason}</dd></div>}
              </dl>
              {order.payment_method === "transfer" && !order.is_paid && order.status !== "cancelled" && (
                <Button look="plain" className="mt-3" busy={busy === "paid"} onClick={() => act("paid", "/paid")}>{t("التحويل وصل", "Transfer received")}</Button>
              )}
              <p className="mt-3">
                <a className="text-nova underline" href={`/${lang}/track/${order.public_token}`} target="_blank">{t("صفحة المتابعة للعميل", "Customer's tracking page")}</a>
              </p>
            </Card>
          </div>
        </div>
      </div>
      <Waybill order={order} store={store} governorate={place?.ar ?? order.governorate} />
    </>
  );
}

function ReturnCard({
  request, busy, onDecide,
}: { request: ReturnRequest; busy: string; onDecide: (body: object) => void }) {
  const t = useT();
  const [note, setNote] = useState("");
  const [restock, setRestock] = useState(!request.is_defective);
  const state = {
    requested: t("في انتظار قرارك", "Waiting for you"),
    approved: t("وافقت، مستني المنتج يرجع", "Approved, waiting for the item"),
    rejected: t("مرفوض", "Rejected"),
    completed: t("اتقفل", "Completed"),
  }[request.status];
  const isActive = request.status === "requested" || request.status === "approved";
  return (
    <Card className={isActive ? "border-wait" : ""}>
      <h2 className="text-lg">
        {request.wants === "refund" ? t("طلب استرجاع", "Return for refund") : t("طلب استبدال", "Exchange request")}
      </h2>
      <p className="mt-1">
        {request.is_defective ? t("العميل بيقول المنتج معيب أو غير مطابق.", "The customer says it is faulty or not as described.") : t("بدون عيب.", "No fault reported.")}{" "}
        {request.reason}
      </p>
      <p className="mt-2"><Badge tone={isActive ? "wait" : "plain"}>{state}</Badge> {request.merchant_note}</p>
      {request.status === "requested" && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-soft">
            {t(
              "الطلب داخل المدة القانونية (14 يوم لأي سبب، و30 يوم للمعيب). ارفض فقط لو المنتج من الاستثناءات القانونية.",
              "This is within the legal period (14 days for any reason, 30 if faulty). Reject only if a legal exception applies.",
            )}
          </p>
          <Field label={t("رد للعميل (مطلوب عند الرفض)", "Reply to the customer (needed to reject)")}>
            <Input value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button busy={busy === "return"} onClick={() => onDecide({ decision: "approved", note })}>{t("موافق", "Approve")}</Button>
            <Button look="danger" disabled={!note.trim() || busy !== ""} onClick={() => onDecide({ decision: "rejected", note })}>{t("رفض", "Reject")}</Button>
          </div>
        </div>
      )}
      {request.status === "approved" && (
        <div className="mt-4 flex flex-wrap items-center gap-4">
          {request.wants === "refund" && (
            <label className="inline-flex min-h-11 items-center gap-2">
              <input type="checkbox" className="size-5 accent-nova" checked={restock} onChange={(event) => setRestock(event.target.checked)} />
              {t("المنتج سليم، رجّعه للمخزون", "It is fine to sell again, return it to stock")}
            </label>
          )}
          <Button busy={busy === "return"} onClick={() => onDecide({ decision: "completed", restock })}>
            {request.wants === "refund" ? t("رجع والفلوس اتردت", "Returned and refunded") : t("الاستبدال تم", "Exchange done")}
          </Button>
        </div>
      )}
    </Card>
  );
}
