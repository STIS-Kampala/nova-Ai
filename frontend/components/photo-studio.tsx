"use client";

import { ImagePlus, LoaderCircle, Sparkles } from "lucide-react";
import { useState } from "react";
import { api, ApiError, errorText } from "@/lib/api";
import { useAction, useMe } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import type { Photo, Product } from "@/lib/types";
import { PosterMaker } from "./poster-maker";
import { Badge, Button, buttonClass, Card, ErrorNote, Field, Input, Note, Picture } from "./ui";

export function PhotoStudio({
  path, product, storeName, onChange,
}: { path: string; product: Product; storeName: string; onChange: () => void }) {
  const t = useT();
  const lang = useLang();
  const { data: me } = useMe();
  const { busy, error, run } = useAction();
  const [styles, setStyles] = useState<string[]>([]);
  const [wishes, setWishes] = useState("");
  const [poster, setPoster] = useState<Photo | null>(null);
  const originals = product.images.filter((image) => image.kind === "original");
  const labels: Record<string, string> = {
    clean: t("تحسين الصورة", "Clean up"),
    white: t("خلفية بيضاء", "White background"),
    lifestyle: t("في البيت", "At home"),
    dark: t("استوديو داكن", "Dark studio"),
    outdoor: t("في الهواء الطلق", "Outdoors"),
    poster: t("بوستر", "Poster"),
  };

  async function act(name: string, work: () => Promise<unknown>) {
    await run(name, work);
    onChange();
  }

  function upload(file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.append("photo", file);
    act("upload", () => api(`${path}/images`, "POST", form));
  }

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg">{t("الصور", "Photos")}</h2>
        <label className={`${buttonClass("plain")} cursor-pointer has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-data`}>
          {busy === "upload" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
          {t("ارفع صورة حقيقية", "Upload a real photo")}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(event) => {
              upload(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="space-y-4">
        <ErrorNote error={error} />
        {product.images.length === 0 && (
          <p className="text-soft">
            {t("ابدأ بصورة واضحة للمنتج نفسه. منها بس بنعمل صور الستوديو.", "Start with a clear photo of the product itself. Studio photos are only made from it.")}
          </p>
        )}
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {product.images.map((image) => (
            <li key={image.id} className={`rounded-lg border p-2 ${image.status === "ready" && !image.is_approved ? "border-wait bg-wait-wash" : "border-line"}`}>
              {image.status === "ready" && (
                <a href={`/api/media/${image.id}`} target="_blank">
                  <Picture id={image.id} alt={image.kind === "original" ? t("الصورة الأصلية", "Original photo") : labels[image.style]} className="aspect-square w-full rounded-md" />
                </a>
              )}
              {image.status === "working" && (
                <div className="grid aspect-square place-items-center rounded-md bg-page text-soft">
                  <span className="flex flex-col items-center gap-2 text-sm">
                    <LoaderCircle className="size-6 animate-spin" aria-hidden /> {t("بتتجهز…", "Being made…")}
                  </span>
                </div>
              )}
              {image.status === "failed" && (
                <div className="grid aspect-square place-items-center overflow-auto rounded-md bg-bad-wash p-2 text-sm text-bad">
                  {errorText(new ApiError(0, image.error, ""), lang)}
                </div>
              )}
              <div className="mt-2 space-y-2">
                <Badge tone={image.kind === "original" ? "good" : "plain"}>
                  {image.kind === "original" ? t("أصلية", "Original") : labels[image.style]}
                </Badge>
                <div className="flex flex-wrap gap-1">
                  {image.status === "ready" && !image.is_approved && (
                    <Button busy={busy === image.id} onClick={() => act(image.id, () => api(`${path}/images/${image.id}/approve`, "POST"))}>
                      {t("نفس منتجي، اعتمدها", "Matches my product")}
                    </Button>
                  )}
                  {image.status === "ready" && image.is_approved && (
                    <Button look="quiet" onClick={() => setPoster(image)}>{t("بوستر بكلام", "Poster with text")}</Button>
                  )}
                  {image.status !== "working" && (
                    <Button
                      look="quiet"
                      onClick={() => {
                        if (window.confirm(t("تحذف الصورة نهائيًا؟", "Delete this photo for good?")))
                          act("delete", () => api(`${path}/images/${image.id}`, "DELETE"));
                      }}
                    >
                      {t("حذف", "Delete")}
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {product.images.some((image) => image.status === "ready" && !image.is_approved) && (
          <Note tone="wait">
            {t(
              "قارن كل صورة بالمنتج الحقيقي قبل اعتمادها. لو فيها تفصيلة مختلفة، احذفها.",
              "Compare each photo with the real product before approving. Delete it if any detail differs.",
            )}
          </Note>
        )}
        {poster && <PosterMaker key={poster.id} imageId={poster.id} product={product} storeName={storeName} onClose={() => setPoster(null)} />}
        {me?.ai_ready && originals.length > 0 && (
          <fieldset className="border-t border-line pt-4">
            <legend className="sr-only">{t("صور ستوديو", "Studio photos")}</legend>
            <h3 className="mb-2 font-medium">{t("اعمل صور ستوديو من الصورة الأصلية", "Make studio photos from the original")}</h3>
            <div className="flex flex-wrap gap-x-5">
              {Object.entries(labels).map(([style, label]) => (
                <label key={style} className="inline-flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-5 accent-nova"
                    checked={styles.includes(style)}
                    disabled={!styles.includes(style) && styles.length >= 5}
                    onChange={(event) => setStyles(event.target.checked ? [...styles, style] : styles.filter((s) => s !== style))}
                  />
                  {label}
                </label>
              ))}
            </div>
            <Field label={t("طلبات للخلفية (اختياري)", "Wishes for the background (optional)")} className="mt-2 max-w-xl">
              <Input value={wishes} maxLength={500} onChange={(event) => setWishes(event.target.value)} />
            </Field>
            <Button
              className="mt-3"
              busy={busy === "studio"}
              disabled={!styles.length || busy !== ""}
              onClick={() => act("studio", () => api(`${path}/studio`, "POST", { styles, instructions: wishes }))}
            >
              <Sparkles className="size-4" aria-hidden />
              {t(`جهّز (${styles.length * 8} رصيد)`, `Make them (${styles.length * 8} credits)`)}
            </Button>
          </fieldset>
        )}
      </div>
    </Card>
  );
}
