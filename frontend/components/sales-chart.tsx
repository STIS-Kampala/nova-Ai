"use client";

import { useEffect, useRef, useState } from "react";
import { useLang, useT } from "@/lib/i18n";
import { count, egp } from "@/lib/lang";
import type { Report } from "@/lib/types";

const H = 220;
const LEFT = 48;
const BOTTOM = 24;
const TOP = 10;

/** A clean number at or above the highest day, so the axis reads 0 / 500 / 1,000. */
function niceTop(highest: number): number {
  if (highest <= 0) return 100;
  const step = 10 ** Math.floor(Math.log10(highest));
  return [1, 2, 4, 5, 10].map((n) => n * step).find((n) => n >= highest)!;
}

/** Time runs left to right in both languages. */
export function SalesChart({ daily }: { daily: Report["daily"] }) {
  const t = useT();
  const lang = useLang();
  const [active, setActive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setWidth] = useState(720);
  // Drawn at its real width, so the labels stay readable on a phone.
  useEffect(() => {
    const watcher = new ResizeObserver(([entry]) => setWidth(Math.max(entry.contentRect.width, 240)));
    if (box.current) watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);
  const top = niceTop(Math.max(...daily.map((day) => day.sales)));
  const band = (W - LEFT) / daily.length;
  const bar = Math.min(band - 2, 24);
  const y = (value: number) => TOP + (H - TOP - BOTTOM) * (1 - value / top);
  const short = (day: string) =>
    new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day));
  const labelEvery = Math.ceil(daily.length / Math.min(7, Math.floor(W / 80)));
  const current = active === null ? null : daily[active];

  return (
    <figure>
      <div ref={box} dir="ltr" className="relative" onPointerLeave={(event) => event.pointerType === "mouse" && setActive(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t("رسم المبيعات اليومية. الأرقام في الجدول تحت.", "Daily sales chart. The figures are in the table below.")}>
          {[0, top / 2, top].map((tick) => (
            <g key={tick}>
              <line x1={LEFT} x2={W} y1={y(tick)} y2={y(tick)} className="stroke-line" strokeWidth={1} />
              <text x={LEFT - 8} y={y(tick) + 4} textAnchor="end" className="fill-soft text-[12px]">{count(tick, lang)}</text>
            </g>
          ))}
          {daily.map((day, index) => {
            const x = LEFT + band * index + (band - bar) / 2;
            const height = y(0) - y(day.sales);
            const r = Math.min(4, height, bar / 2);
            return (
              <g key={day.day}>
                {height > 0 && (
                  <path
                    d={`M${x},${y(0)} V${y(day.sales) + r} Q${x},${y(day.sales)} ${x + r},${y(day.sales)} H${x + bar - r} Q${x + bar},${y(day.sales)} ${x + bar},${y(day.sales) + r} V${y(0)} Z`}
                    className="fill-data"
                    opacity={active === null || active === index ? 1 : 0.45}
                  />
                )}
                {index % labelEvery === 0 && (
                  <text x={x + bar / 2} y={H - 6} textAnchor="middle" className="fill-soft text-[12px]">{short(day.day)}</text>
                )}
                <rect x={LEFT + band * index} y={TOP} width={band} height={H - TOP - BOTTOM} fill="transparent" onPointerEnter={() => setActive(index)} onPointerDown={() => setActive(index)} />
              </g>
            );
          })}
        </svg>
        {current && active !== null && (
          <div
            dir="auto"
            className="pointer-events-none absolute top-0 rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-md"
            style={active < daily.length / 2 ? { left: `${((LEFT + band * (active + 1)) / W) * 100}%` } : { right: `${(1 - (LEFT + band * active) / W) * 100}%` }}
          >
            <p className="font-semibold">{egp(current.sales, lang)}</p>
            <p className="text-soft">{short(current.day)} · {t(`${current.orders} طلب`, `${current.orders} orders`)}</p>
          </div>
        )}
      </div>
      <details className="mt-3">
        <summary className="min-h-11 py-2 text-nova">{t("الأرقام في جدول", "Show as a table")}</summary>
        <div className="max-h-72 overflow-auto">
          <table className="w-full max-w-md">
            <thead className="text-soft"><tr>{[t("اليوم", "Day"), t("المبيعات", "Sales"), t("الطلبات", "Orders")].map((head) => <th key={head} className="py-1 text-start font-normal">{head}</th>)}</tr></thead>
            <tbody>
              {daily.map((day) => (
                <tr key={day.day} className="border-t border-line">
                  <td className="py-1">{short(day.day)}</td><td>{egp(day.sales, lang)}</td><td>{count(day.orders, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
