"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";
import { SalesChart } from "@/components/sales-chart";
import { Badge, Button, Card, ErrorNote, Loading, Note, PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction, useGet, useMe, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { count, days as daysText, egp, pick } from "@/lib/lang";
import type { Report } from "@/lib/types";

type Explanation = { summary: string; reasons: string[]; actions: string[] };

export default function InsightsPage() {
  const t = useT();
  const lang = useLang();
  const path = useStorePath();
  const [days, setDays] = useState(30);
  const { data: me } = useMe();
  const { data, error, isLoading } = useGet<Report>(`${path}/insights?days=${days}`, { keepPreviousData: true });
  const { busy, error: aiError, run } = useAction();
  const [explained, setExplained] = useState<{ days: number; text: Explanation } | null>(null);

  async function explain() {
    const text = await run("explain", () => api<Explanation>(`${path}/insights/explain?days=${days}&language=${lang}`, "POST"));
    if (text) setExplained({ days, text });
  }

  return (
    <>
      <PageTitle
        actions={
          <div role="group" aria-label={t("الفترة", "Period")} className="flex gap-1">
            {[7, 30, 90].map((option) => (
              <button
                key={option}
                aria-pressed={days === option}
                onClick={() => setDays(option)}
                className={`min-h-11 rounded-lg px-3 ${days === option ? "bg-nova text-white" : "hover:bg-nova-wash"}`}
              >
                {t("آخر", "Last")} {daysText(option, lang)}
              </button>
            ))}
          </div>
        }
      >
        {t("الأرقام", "Numbers")}
      </PageTitle>
      <ErrorNote error={error ?? aiError} />
      {!data && !error && <Loading />}
      {data && (
        <div className={`space-y-6 transition-opacity ${isLoading ? "opacity-50" : ""}`} aria-busy={isLoading}>
          <Tiles data={data} />
          <Card>
            <h2 className="mb-4 text-lg">{t("المبيعات كل يوم (جنيه)", "Sales per day (EGP)")}</h2>
            <SalesChart daily={data.daily} />
          </Card>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg">{t("إيه اللي اتغير؟", "What changed?")}</h2>
                {me?.ai_ready && (
                  <Button look="plain" busy={busy !== ""} onClick={explain}><Sparkles className="size-4" aria-hidden /> {t("اشرحها لي", "Explain it")}</Button>
                )}
              </div>
              <Change data={data} />
              {explained?.days === days && (
                <div className="mt-4 space-y-2 border-t border-line pt-4">
                  <p>{explained.text.summary}</p>
                  <ul className="list-inside list-disc">{explained.text.reasons.map((line) => <li key={line}>{line}</li>)}</ul>
                  <p className="font-medium">{t("اعمل إيه دلوقتي", "What to do now")}</p>
                  <ol className="list-inside list-decimal">{explained.text.actions.map((line) => <li key={line}>{line}</li>)}</ol>
                </div>
              )}
            </Card>
            <Card>
              <h2 className="mb-2 text-lg">{t("المتوقع في الـ30 يوم الجاية", "Expected over the next 30 days")}</h2>
              {data.forecast.ready ? (
                <>
                  <p className="text-2xl font-semibold">{egp(Math.round(data.forecast.expected!), lang)}</p>
                  <p>{t("على الأغلب بين", "Most likely between")} {egp(Math.round(data.forecast.low!), lang)} {t("و", "and")} {egp(Math.round(data.forecast.high!), lang)}</p>
                  <p className="mt-2 text-sm text-soft">
                    {t(
                      `متوسط مبيعاتك في آخر 4 أسابيع لو كملت بنفس المعدل، من ${data.forecast.days_of_history} يوم مبيعات. لا يحسب المواسم.`,
                      `Your last four weeks carried forward, from ${data.forecast.days_of_history} days of sales. It does not know about seasons.`,
                    )}
                  </p>
                </>
              ) : (
                <p className="text-soft">
                  {t(
                    `محتاجين ${data.forecast.days_needed} يوم مبيعات على الأقل. عندك ${data.forecast.days_of_history}.`,
                    `This needs at least ${data.forecast.days_needed} days of sales. You have ${data.forecast.days_of_history}.`,
                  )}
                </p>
              )}
            </Card>
          </div>
          <ProductTable data={data} />
          <StockTable data={data} />
        </div>
      )}
    </>
  );
}

function Tiles({ data: { current, previous } }: { data: Report }) {
  const t = useT();
  const lang = useLang();
  const tiles = [
    { label: t("المبيعات", "Sales"), now: current.sales, before: previous.sales, show: (n: number) => egp(Math.round(n), lang) },
    { label: t("الطلبات", "Orders"), now: current.orders, before: previous.orders, show: (n: number) => count(n, lang) },
    { label: t("صافي الربح", "Net profit"), now: current.profit, before: previous.profit, show: (n: number) => egp(Math.round(n), lang) },
    { label: t("رفض الاستلام", "Refused deliveries"), now: current.refusal_percent, before: previous.refusal_percent, show: (n: number) => `${count(n, lang)}%` },
  ];
  return (
    <>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map(({ label, now, before, show }) => (
          <div key={label} className="rounded-xl border border-line bg-card p-4">
            <dt className="text-soft">{label}</dt>
            <dd className="text-2xl font-semibold">{now === null ? t("لا يوجد بعد", "None yet") : show(now)}</dd>
            <dd className="text-sm text-soft">{t("الفترة اللي قبلها:", "Period before:")} {before === null ? "—" : show(before)}</dd>
          </div>
        ))}
      </dl>
      {current.items_without_cost > 0 && (
        <Note tone="wait">
          {t("الربح أعلى من الحقيقي: فيه منتجات اتباعت من غير تكلفة مسجلة.", "Profit is overstated: some products sold have no cost recorded.")}
        </Note>
      )}
      <p className="text-sm text-soft">
        {t(
          "المبيعات لا تشمل الملغي والمرفوض والمرتجع. الربح من الطلبات اللي اتسلمت، بعد التكلفة والشحن والتغليف والعمولة والإعلانات.",
          "Sales leave out cancelled, refused and returned orders. Profit counts delivered orders after product cost, courier, packaging, fees and ads.",
        )}
      </p>
    </>
  );
}

function Change({ data: { change, previous } }: { data: Report }) {
  const t = useT();
  const lang = useLang();
  const signed = (amount: number) => `${amount < 0 ? "−" : "+"} ${egp(Math.abs(Math.round(amount)), lang)}`;
  if (!previous.orders) return <p className="mt-2 text-soft">{t("مفيش فترة سابقة نقارن بيها.", "There is no earlier period to compare with.")}</p>;
  return (
    <div className="mt-2 space-y-3">
      <p>
        {change.total < 0 ? t("المبيعات نزلت", "Sales fell by") : t("المبيعات زادت", "Sales rose by")}{" "}
        <strong>{egp(Math.abs(Math.round(change.total)), lang)}</strong>.
      </p>
      <dl>
        <div className="flex justify-between"><dt>{t("بسبب عدد الطلبات", "From the number of orders")}</dt><dd className="tabular-nums">{signed(change.from_order_count)}</dd></div>
        <div className="flex justify-between"><dt>{t("بسبب قيمة الطلب", "From the size of each order")}</dt><dd className="tabular-nums">{signed(change.from_order_size)}</dd></div>
      </dl>
      {change.products.length > 0 && (
        <ul className="border-t border-line pt-3">
          {change.products.map((product) => (
            <li key={product.title_ar} className="flex justify-between gap-3">
              <span>{pick(product, "title", lang)} {product.out_of_stock && <Badge tone="bad">{t("خلصان", "Sold out")}</Badge>}</span>
              <span className="tabular-nums whitespace-nowrap">{signed(product.change)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const CELL = "px-3 py-2 text-start whitespace-nowrap";

function ProductTable({ data }: { data: Report }) {
  const t = useT();
  const lang = useLang();
  if (!data.products.length) return null;
  return (
    <Card>
      <h2 className="mb-3 text-lg">{t("أكتر المنتجات ربحًا", "Most profitable products")}</h2>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="text-soft"><tr>{[t("المنتج", "Product"), t("اتباع", "Sold"), t("مبيعات", "Sales"), t("ربح قبل الشحن والإعلان", "Profit before delivery and ads")].map((head) => <th key={head} className={`${CELL} font-normal`}>{head}</th>)}</tr></thead>
          <tbody>
            {data.products.map((row) => (
              <tr key={row.product_id ?? row.title_ar} className="border-t border-line">
                <td className="px-3 py-2">{pick(row, "title", lang)}</td>
                <td className={CELL}>{count(row.units, lang)}</td>
                <td className={CELL}>{egp(row.sales, lang)}</td>
                <td className={CELL}>{row.gross_profit === null ? t("التكلفة غير مسجلة", "Cost not recorded") : egp(row.gross_profit, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function StockTable({ data }: { data: Report }) {
  const t = useT();
  const lang = useLang();
  if (!data.stock.length) return null;
  return (
    <Card>
      <h2 className="mb-3 text-lg">{t("المخزون", "Stock")}</h2>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="text-soft"><tr>{[t("المنتج", "Product"), t("متاح", "In stock"), t("بيخلص في", "Runs out in"), t("اطلب لشهر", "Order for a month")].map((head) => <th key={head} className={`${CELL} font-normal`}>{head}</th>)}</tr></thead>
          <tbody>
            {data.stock.map((row) => (
              <tr key={row.product_id} className="border-t border-line">
                <td className="px-3 py-2">{pick(row, "title", lang)}</td>
                <td className={CELL}>{count(row.stock, lang)} {row.is_low && <Badge tone="bad">{t("قليل", "Low")}</Badge>}</td>
                <td className={CELL}>{row.days_left === null ? t("مفيش بيع كفاية", "Not enough sales") : daysText(row.days_left, lang)}</td>
                <td className={CELL}>{row.reorder ? count(row.reorder, lang) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
