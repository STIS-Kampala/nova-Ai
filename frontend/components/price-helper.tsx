"use client";

import { useGet } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { count, egp } from "@/lib/lang";
import type { PriceBreakdown, Product } from "@/lib/types";
import { Button, Note } from "./ui";

/** Shows the arithmetic behind the suggested price. The owner still chooses the price. */
export function PriceHelper({ path, product }: { path: string; product: Product }) {
  const t = useT();
  const lang = useLang();
  // The key carries cost and price so the sum is redone after either is saved.
  const { data } = useGet<{ suggested: PriceBreakdown; current: PriceBreakdown | null }>(
    product.cost_price ? `${path}/price?for=${product.cost_price}-${product.price}` : null,
  );
  if (!product.cost_price)
    return (
      <p className="mt-4 text-soft">
        {t("احفظ التكلفة عشان نحسب لك سعر مناسب.", "Save your cost to get a suggested price.")}
      </p>
    );
  if (!data) return null;
  const { suggested, current } = data;
  const rows: [string, keyof PriceBreakdown, string][] = [
    [t("العميل يدفع للمنتج", "Customer pays for the product"), "price", ""],
    [t("العميل يدفع للشحن", "Customer pays for delivery"), "shipping_paid_by_customer", "+"],
    [t("تكلفة المنتج", "Product cost"), "product_cost", "−"],
    [t("التغليف", "Packaging"), "packaging", "−"],
    [t("شركة الشحن", "Courier"), "courier", "−"],
    [t("نصيبه من الطلبات المرفوضة", "Share of refused orders"), "refusal_loss", "−"],
    [t("عمولة التحصيل", "Collection fee"), "collection_fee", "−"],
    [t("ربحك من الطلب", "Your profit per order"), "profit", "="],
  ];
  const isLoss = current !== null && current.profit <= 0;

  return (
    <div className="mt-6 border-t border-line pt-4">
      {isLoss && (
        <div className="mb-4">
          <Note tone="bad">{t("السعر الحالي بيخسّرك في المتوسط.", "At this price you lose money on average.")}</Note>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full max-w-2xl text-start">
          <thead>
            <tr className="text-soft">
              <th className="py-1 text-start font-normal">{t("لكل طلب بيوصل", "Per delivered order")}</th>
              {current && <th className="px-3 text-end font-normal">{t("سعرك", "Your price")}</th>}
              <th className="px-3 text-end font-normal">{t("المقترح", "Suggested")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, key, sign]) => (
              <tr key={key} className={key === "profit" ? "border-t border-line font-semibold" : "font-normal"}>
                <th scope="row" className="py-1 text-start [font-weight:inherit]">{label}</th>
                {[current, suggested].map(
                  (side, index) =>
                    side && (
                      <td key={index} className="px-3 text-end whitespace-nowrap tabular-nums">
                        {sign === "−" ? "− " : sign === "+" ? "+ " : ""}{egp(side[key], lang)}
                      </td>
                    ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          look="plain"
          onClick={() => {
            const field = document.querySelector<HTMLInputElement>("#price");
            if (field) field.value = String(suggested.price);
            field?.focus();
          }}
        >
          {t("استخدم", "Use")} {egp(suggested.price, lang)}
        </Button>
        <p className="text-sm text-soft">
          {t(
            `محسوب على هامش ${count(suggested.margin_percent, lang)}% ونسبة رفض وتكاليف من إعدادات المتجر.`,
            `Based on a ${count(suggested.margin_percent, lang)}% margin and the refusal rate and costs in Settings.`,
          )}
        </p>
      </div>
    </div>
  );
}
