"use client";

import { Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ManualOrder } from "@/components/manual-order";
import { Badge, Button, Empty, ErrorNote, Loading, PageTitle } from "@/components/ui";
import { useAction, useGet, useGovernorates, useStorePath } from "@/lib/hooks";
import { api } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { date, egp } from "@/lib/lang";
import { CHANNELS, ORDER_STATUS } from "@/lib/labels";
import type { Order, OrderStatus } from "@/lib/types";

export default function OrdersPage() {
  const t = useT();
  const lang = useLang();
  const side = lang === "ar" ? 0 : 1;
  const here = usePathname();
  const path = `${useStorePath()}/orders`;
  const places = useGovernorates();
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [adding, setAdding] = useState(false);
  const [older, setOlder] = useState<{ status: string; rows: Order[]; done: boolean }>({ status: "", rows: [], done: false });
  const { data, error, mutate } = useGet<Order[]>(`${path}${status ? `?status=${status}` : ""}`, { refreshInterval: 30_000 });
  const { busy, error: moreError, run } = useAction();
  const extra = older.status === status ? older : { status, rows: [], done: false };
  const known = new Set(data?.map((order) => order.id));
  const orders = data && [...data, ...extra.rows.filter((order) => !known.has(order.id))];

  async function loadMore() {
    const last = orders?.at(-1);
    if (!last) return;
    const query = new URLSearchParams({ before: String(last.number), ...(status && { status }) });
    const rows = await run("more", () => api<Order[]>(`${path}?${query}`));
    if (rows) setOlder({ status, rows: [...extra.rows, ...rows], done: rows.length < 50 });
  }

  return (
    <>
      <PageTitle
        actions={
          <Button look="plain" onClick={() => setAdding(!adding)} aria-expanded={adding}>
            <Plus className="size-4" aria-hidden /> {t("سجّل طلب من برة المتجر", "Add an outside order")}
          </Button>
        }
      >
        {t("الطلبات", "Orders")}
      </PageTitle>
      {adding && (
        <ManualOrder
          onDone={() => {
            setAdding(false);
            mutate();
          }}
        />
      )}
      <div className="mb-4 flex gap-1 overflow-x-auto pb-1" role="group" aria-label={t("تصفية بالحالة", "Filter by status")}>
        {(["", ...Object.keys(ORDER_STATUS)] as (OrderStatus | "")[]).map((key) => (
          <button
            key={key || "all"}
            aria-pressed={status === key}
            onClick={() => setStatus(key)}
            className={`min-h-11 rounded-lg px-3 whitespace-nowrap ${status === key ? "bg-nova text-white" : "hover:bg-nova-wash"}`}
          >
            {key ? ORDER_STATUS[key].text[side] : t("الكل", "All")}
          </button>
        ))}
      </div>
      <ErrorNote error={error ?? moreError} />
      {!orders && !error && <Loading />}
      {orders?.length === 0 && (
        <Empty title={t("مفيش طلبات هنا", "No orders here")}>
          {t("طلبات المتجر بتظهر هنا لوحدها.", "Orders from your store appear here by themselves.")}
        </Empty>
      )}
      {orders && orders.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {orders.map((order) => {
            const place = places.find((item) => item.code === order.governorate);
            const returning = order.return_requests.some((request) => request.status === "requested");
            return (
              <li key={order.id}>
                <Link href={`${here}/${order.id}`} className="grid gap-x-4 gap-y-1 px-4 py-3 hover:bg-page sm:grid-cols-[5rem_1fr_auto_auto] sm:items-center">
                  <span className="font-semibold tabular-nums">#{order.number}</span>
                  <span className="min-w-0">
                    <span className="block truncate">{order.customer_name}</span>
                    <span className="block text-sm text-soft">
                      {[place?.[lang], CHANNELS[order.channel]?.[side], date(order.created_at, lang, true)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-1">
                    <Badge tone={ORDER_STATUS[order.status].tone}>{ORDER_STATUS[order.status].text[side]}</Badge>
                    {returning && <Badge tone="wait">{t("طلب استرجاع", "Return request")}</Badge>}
                    {order.status === "new" && order.risk_flags.length > 0 && (
                      <Badge tone="bad">
                        <TriangleAlert className="size-3.5" aria-hidden /> {t("راجعه", "Check first")}
                      </Badge>
                    )}
                  </span>
                  <span className="font-medium tabular-nums sm:text-end">{egp(order.total, lang)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {data?.length === 50 && !extra.done && (
        <Button look="plain" className="mt-4" busy={busy === "more"} onClick={loadMore}>
          {t("عرض طلبات أقدم", "Show older orders")}
        </Button>
      )}
    </>
  );
}
