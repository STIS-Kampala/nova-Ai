"use client";

import { Check, CircleAlert, ImagePlus, LoaderCircle, Send, X } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSWRConfig } from "swr";
import { api, ApiError, errorText } from "@/lib/api";
import { useAction, useGet, useMe, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { count, egp } from "@/lib/lang";
import type { Approval, AssistantMessage, Photo } from "@/lib/types";
import { Badge, Button, buttonClass, ErrorNote, Note, Picture, TextArea } from "./ui";

const STEPS: Record<string, [string, string]> = {
  sales_report: ["راجع أرقام البيع", "Checked the sales figures"],
  stock_report: ["راجع المخزون", "Checked stock"],
  list_products: ["راجع المنتجات", "Looked at the products"],
  list_orders: ["راجع الطلبات", "Looked at the orders"],
  create_product: ["عمل مسودة منتج", "Created a draft product"],
  write_listing: ["كتب صفحة المنتج", "Wrote the product page"],
  create_photos: ["بدأ صور الستوديو", "Started studio photos"],
  set_cost: ["سجّل التكلفة", "Saved the cost"],
  suggest_price: ["حسب السعر", "Worked out a price"],
  request_price: ["جهّز السعر", "Prepared the price"],
  request_stock: ["جهّز الكمية", "Prepared the stock count"],
  request_publish: ["طلب موافقة على النشر", "Asked to publish"],
  draft_campaign: ["كتب مسودة حملة", "Drafted a campaign"],
  request_campaign_approval: ["طلب موافقة على الحملة", "Asked to approve the campaign"],
  search_suppliers: ["دوّر في عروض الموردين", "Searched supplier offers"],
};

export function AssistantChat() {
  const t = useT();
  const lang = useLang();
  const path = useStorePath();
  const { storeId } = useParams<{ storeId: string }>();
  const { data: me } = useMe();
  const { mutate: refresh } = useSWRConfig();
  const { data: messages, mutate } = useGet<AssistantMessage[]>(`${path}/assistant`, {
    refreshInterval: (latest) => (latest?.at(-1)?.status === "working" ? 1500 : 0),
  });
  const { busy, error, run } = useAction();
  const [text, setText] = useState("");
  const [image, setImage] = useState<Photo | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const last = messages?.at(-1);
  const isWorking = last?.status === "working";

  useEffect(() => {
    if (last) end.current?.scrollIntoView({ block: "nearest" });
  }, [last?.id, last?.status, last]);

  // Whatever the assistant did may show elsewhere on the page.
  useEffect(() => {
    if (last?.status === "done") {
      refresh((key) => typeof key === "string" && key !== `${path}/assistant`);
    }
  }, [last?.id, last?.status, path, refresh]);

  async function send(event?: React.FormEvent) {
    event?.preventDefault();
    if (!text.trim() || isWorking || busy) return;
    const sent = await run("send", () =>
      api(`${path}/assistant`, "POST", { text, image_id: image?.id ?? null }),
    );
    if (!sent) return;
    setText("");
    setImage(null);
    await mutate();
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.append("photo", file);
    const photo = await run("upload", () => api<Photo>(`${path}/images`, "POST", form));
    if (photo) setImage(photo);
  }

  const starters = [
    t("ضيف منتج جديد من الصورة دي", "Add a new product from this photo"),
    t("ليه البيع اتغير الأسبوع ده؟", "Why did sales change this week?"),
    t("إيه المنتجات اللي محتاجة أطلبها؟", "Which products should I reorder?"),
  ];

  return (
    <section
      aria-label={t("المساعد", "Assistant")}
      className="flex min-h-[70dvh] flex-col rounded-xl border border-line bg-card lg:h-[calc(100dvh-3rem)]"
    >
      <div className="flex-1 space-y-5 overflow-y-auto p-5" aria-live="polite">
        {messages?.length === 0 && (
          <div className="py-8">
            <h1 className="text-2xl">{t("قولي عايز تعمل إيه.", "Tell me what you want done.")}</h1>
            <p className="mt-2 max-w-xl text-soft">
              {t(
                "بجهّز المنتجات والصور والأسعار والإعلانات، وأي حاجة العملاء هيشوفوها بتستنى موافقتك.",
                "I prepare products, photos, prices and ads. Anything customers will see waits for your approval.",
              )}
            </p>
            {me?.ai_ready && (
              <div className="mt-5 flex flex-wrap gap-2">
                {starters.map((starter) => (
                  <Button key={starter} look="plain" onClick={() => setText(starter)}>
                    {starter}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
        {me && !me.ai_ready && (
          <Note tone="wait">
            <p>
              {t(
                "المساعد لسه مش متوصل على الخادم ده. تقدر تعمل كل حاجة يدوي:",
                "The assistant is not connected on this server yet. You can do everything by hand:",
              )}
            </p>
            <p className="mt-2 flex flex-wrap gap-2">
              <Link href={`/${lang}/dashboard/${storeId}/products`} className={buttonClass("plain")}>
                {t("ضيف منتج", "Add a product")}
              </Link>
              <Link href={`/${lang}/dashboard/${storeId}/settings`} className={buttonClass("plain")}>
                {t("اضبط المتجر", "Set up the store")}
              </Link>
            </p>
          </Note>
        )}
        {messages?.map((message) => (
          <Message key={message.id} message={message} onDecided={() => mutate()} />
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="space-y-3 border-t border-line p-4">
        <ErrorNote error={error} />
        {image && (
          <div className="flex items-center gap-2">
            <Picture id={image.id} alt={t("الصورة المرفقة", "Attached photo")} className="size-16 rounded-lg" />
            <Button look="quiet" onClick={() => setImage(null)}>
              <X className="size-4" aria-hidden /> {t("إزالة", "Remove")}
            </Button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <label
            className={`${buttonClass("plain")} cursor-pointer has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-data ${me?.ai_ready ? "" : "pointer-events-none opacity-55"}`}
          >
            {busy === "upload" ? (
              <LoaderCircle className="size-5 animate-spin" aria-hidden />
            ) : (
              <ImagePlus className="size-5" aria-hidden />
            )}
            <span className="sr-only">{t("ارفع صورة منتج", "Upload a product photo")}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={!me?.ai_ready}
              onChange={(event) => {
                upload(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          <TextArea
            aria-label={t("رسالتك للمساعد", "Your message")}
            rows={1}
            value={text}
            maxLength={3000}
            disabled={!me?.ai_ready}
            placeholder={t("اكتب طلبك هنا", "Write your request")}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) send(event);
            }}
          />
          <Button type="submit" busy={busy === "send"} disabled={!text.trim() || isWorking || !me?.ai_ready}>
            <Send className="size-5 rtl:-scale-x-100" aria-hidden />
            <span className="sr-only">{t("إرسال", "Send")}</span>
          </Button>
        </div>
      </form>
    </section>
  );
}

function Message({ message, onDecided }: { message: AssistantMessage; onDecided: () => void }) {
  const t = useT();
  const lang = useLang();
  const { storeId } = useParams<{ storeId: string }>();
  const base = `/${lang}/dashboard/${storeId}`;

  if (message.role === "merchant")
    return (
      <div className="ms-auto w-fit max-w-[85%] rounded-xl bg-nova-wash px-4 py-3">
        {message.image_id && (
          <Picture
            id={message.image_id}
            alt={t("الصورة المرفقة", "Attached photo")}
            className="mb-2 max-h-48 rounded-lg"
          />
        )}
        <p dir="auto" className="whitespace-pre-wrap">{message.text}</p>
      </div>
    );

  return (
    <div className="max-w-2xl space-y-3">
      {message.steps.length > 0 && (
        <ul className="space-y-1 text-sm text-soft">
          {message.steps.map((step, index) => (
            <li key={index} className="flex items-center gap-2">
              {step.ok ? (
                <Check className="size-4 text-nova" aria-hidden />
              ) : (
                <CircleAlert className="size-4 text-bad" aria-hidden />
              )}
              {STEPS[step.tool]?.[lang === "ar" ? 0 : 1] ?? step.tool}
              {!step.ok && <span className="font-medium text-bad">{t("لم تتم", "Not done")}</span>}
              {step.product_id && (
                <Link href={`${base}/products/${step.product_id}`} className="text-nova underline">
                  {t("افتح المنتج", "Open product")}
                </Link>
              )}
              {step.campaign_id && (
                <Link href={`${base}/marketing`} className="text-nova underline">
                  {t("افتح الحملة", "Open campaign")}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {message.status === "working" && (
        <p className="flex items-center gap-2 text-soft">
          <LoaderCircle className="size-4 animate-spin" aria-hidden /> {t("شغال على طلبك…", "Working on it…")}
        </p>
      )}
      {message.status === "failed" && (
        <Note tone="bad">{errorText(new ApiError(0, message.error, ""), lang)}</Note>
      )}
      {message.text && <p dir="auto" className="whitespace-pre-wrap">{message.text}</p>}
      {message.approvals.map((approval) => (
        <ApprovalCard key={approval.id} approval={approval} onDecided={onDecided} />
      ))}
    </div>
  );
}

function ApprovalCard({ approval, onDecided }: { approval: Approval; onDecided: () => void }) {
  const t = useT();
  const lang = useLang();
  const path = useStorePath();
  const { busy, error, run } = useAction();
  const p = approval.payload;
  const text = {
    publish_product: () => t(`عرض «${p.product}» للبيع بسعر ${egp(+p.price, lang)}`, `Put “${p.product}” on sale at ${egp(+p.price, lang)}`),
    change_price: () => t(`تغيير سعر «${p.product}» من ${egp(+p.old_price, lang)} إلى ${egp(+p.price, lang)}`, `Change the price of “${p.product}” from ${egp(+p.old_price, lang)} to ${egp(+p.price, lang)}`),
    change_stock: () => t(`تغيير كمية «${p.product}» من ${count(+p.old_stock, lang)} إلى ${count(+p.stock, lang)}`, `Change the stock of “${p.product}” from ${count(+p.old_stock, lang)} to ${count(+p.stock, lang)}`),
    approve_campaign: () => t(`اعتماد حملة «${p.campaign}» بميزانية ${egp(+p.budget, lang)}`, `Approve the campaign “${p.campaign}” with a budget of ${egp(+p.budget, lang)}`),
  }[approval.action]();

  async function decide(decision: "approve" | "decline") {
    await run(decision, () => api(`${path}/assistant/approvals/${approval.id}/${decision}`, "POST"));
    onDecided();
  }

  if (approval.status !== "pending")
    return (
      <p className="flex flex-wrap items-center gap-2 text-soft">
        <Badge tone={approval.status === "approved" ? "good" : "plain"}>
          {approval.status === "approved" ? t("وافقت", "Approved") : t("رفضت", "Declined")}
        </Badge>
        {text}
      </p>
    );
  return (
    <div className="rounded-lg border-s-4 border-wait bg-wait-wash px-4 py-3 text-wait-ink">
      <p className="font-medium">{text}</p>
      <div className="mt-3 flex gap-2">
        <Button busy={busy === "approve"} disabled={busy !== ""} onClick={() => decide("approve")}>
          {t("موافق", "Approve")}
        </Button>
        <Button look="plain" busy={busy === "decline"} disabled={busy !== ""} onClick={() => decide("decline")}>
          {t("لا", "Decline")}
        </Button>
      </div>
      <div className="mt-2 empty:hidden"><ErrorNote error={error} /></div>
    </div>
  );
}
