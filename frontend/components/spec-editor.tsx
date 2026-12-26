"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { Spec } from "@/lib/types";
import { Badge, Button, Card, Input } from "./ui";

export function SpecEditor({
  specs, busy, onSave,
}: { specs: Spec[]; busy: boolean; onSave: (specs: Spec[]) => void }) {
  const t = useT();
  const [rows, setRows] = useState(specs);
  const change = (index: number, values: Partial<Spec>) =>
    setRows(rows.map((row, i) => (i === index ? { ...row, ...values } : row)));
  const source = {
    merchant: t("من كلامك", "From your notes"),
    photo: t("من الصورة", "From the photo"),
    ai_guess: t("تخمين، راجعه", "A guess, check it"),
  };

  return (
    <Card>
      <h2 className="text-lg">{t("المواصفات", "Specs")}</h2>
      <p className="mb-4 text-soft">
        {t(
          "أكّد كل مواصفة صحيحة واحذف الباقي. المنتج لا يُعرض بمواصفات غير مؤكدة.",
          "Confirm each spec that is true and delete the rest. A product cannot go on sale with unconfirmed specs.",
        )}
      </p>
      <ul className="space-y-3">
        {rows.map((row, index) => (
          <li
            key={index}
            className={`rounded-lg border p-3 ${row.confirmed ? "border-line" : "border-wait bg-wait-wash"}`}
          >
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Input aria-label={t("المواصفة بالعربي", "Spec in Arabic")} placeholder="اللون" dir="rtl" value={row.name_ar} onChange={(e) => change(index, { name_ar: e.target.value })} />
              <Input aria-label={t("القيمة بالعربي", "Value in Arabic")} placeholder="أسود" dir="rtl" value={row.value_ar} onChange={(e) => change(index, { value_ar: e.target.value })} />
              <Input aria-label={t("المواصفة بالإنجليزي", "Spec in English")} placeholder="Colour" dir="ltr" value={row.name_en} onChange={(e) => change(index, { name_en: e.target.value })} />
              <Input aria-label={t("القيمة بالإنجليزي", "Value in English")} placeholder="Black" dir="ltr" value={row.value_en} onChange={(e) => change(index, { value_en: e.target.value })} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-11 items-center gap-2 font-medium">
                <input type="checkbox" className="size-5 accent-nova" checked={row.confirmed} onChange={(e) => change(index, { confirmed: e.target.checked })} />
                {t("صحيحة", "This is true")}
              </label>
              <Badge tone={row.source === "ai_guess" ? "wait" : "plain"}>{source[row.source]}</Badge>
              <Button look="quiet" className="ms-auto" onClick={() => setRows(rows.filter((_, i) => i !== index))}>
                <Trash2 className="size-4" aria-hidden /> {t("حذف", "Delete")}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          look="plain"
          onClick={() =>
            setRows([...rows, { name_ar: "", name_en: "", value_ar: "", value_en: "", source: "merchant", confirmed: true }])
          }
        >
          <Plus className="size-4" aria-hidden /> {t("مواصفة", "Add a spec")}
        </Button>
        <Button busy={busy} onClick={() => onSave(rows.filter((row) => row.name_ar.trim() && row.value_ar.trim()))}>
          {t("حفظ المواصفات", "Save specs")}
        </Button>
      </div>
    </Card>
  );
}
