"use client";

import { Minus, Plus } from "lucide-react";
import { useLang, useT } from "@/lib/i18n";
import { count } from "@/lib/lang";

export function Quantity({
  value, min = 1, max, onChange,
}: { value: number; min?: number; max: number; onChange: (value: number) => void }) {
  const t = useT();
  const lang = useLang();
  const step = "grid size-11 place-items-center disabled:opacity-40";
  return (
    <div className="inline-flex items-center rounded-lg border border-field">
      <button type="button" className={step} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={t("أقل", "Less")}>
        <Minus className="size-4" aria-hidden />
      </button>
      <output className="w-8 text-center tabular-nums">{count(value, lang)}</output>
      <button type="button" className={step} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={t("أكتر", "More")}>
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}
