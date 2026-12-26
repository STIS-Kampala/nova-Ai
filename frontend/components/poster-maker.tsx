"use client";

import { Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLang, useT } from "@/lib/i18n";
import { egp, pick } from "@/lib/lang";
import type { Product } from "@/lib/types";
import { Button, Field, Input } from "./ui";

const WIDTH = 1080;
const HEIGHT = 1350;
const BAND = 330;

/** Puts text on a photo in the browser, so Arabic is spelled right and the price is exact. */
export function PosterMaker({
  imageId, product, storeName, onClose,
}: { imageId: string; product: Product; storeName: string; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [title, setTitle] = useState(pick(product, "title", lang) || product.raw_name);
  const [line, setLine] = useState(product.price ? egp(product.price, lang) : "");

  useEffect(() => {
    let cancelled = false;
    const photo = new Image();
    photo.src = `/api/media/${imageId}`;
    Promise.all([photo.decode(), document.fonts.ready]).then(() => {
      const pen = canvas.current?.getContext("2d");
      if (cancelled || !pen) return;
      const style = getComputedStyle(document.documentElement);
      const family = getComputedStyle(document.body).fontFamily;
      const space = HEIGHT - BAND;
      const scale = Math.max(WIDTH / photo.width, space / photo.height);
      const [w, h] = [photo.width * scale, photo.height * scale];
      pen.drawImage(photo, (WIDTH - w) / 2, (space - h) / 2, w, h);
      pen.fillStyle = style.getPropertyValue("--color-nova-dark") || "#0a4636";
      pen.fillRect(0, space, WIDTH, BAND);
      pen.fillStyle = "white";
      pen.textAlign = "center";
      pen.direction = lang === "ar" ? "rtl" : "ltr";
      const write = (text: string, y: number, size: number, weight: number) => {
        // Shrink long text until it fits the poster.
        do pen.font = `${weight} ${size}px ${family}`;
        while (pen.measureText(text).width > WIDTH - 100 && --size > 20);
        pen.fillText(text, WIDTH / 2, y);
      };
      write(title, space + 110, 62, 600);
      write(line, space + 205, 68, 600);
      write(storeName, space + 285, 36, 400);
    }).catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [imageId, title, line, storeName, lang]);

  function download() {
    canvas.current?.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "poster.jpg";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    }, "image/jpeg", 0.92);
  }

  return (
    <div className="grid gap-5 border-t border-line pt-4 sm:grid-cols-[minmax(0,18rem)_1fr]">
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label={`${title}, ${line}, ${storeName}`}
        className="w-full rounded-lg border border-line"
      />
      <div className="space-y-4">
        <Field label={t("العنوان", "Title")}>
          <Input value={title} maxLength={60} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label={t("السعر أو جملة قصيرة", "Price or a short line")}>
          <Input value={line} maxLength={60} onChange={(event) => setLine(event.target.value)} />
        </Field>
        <div className="flex gap-2">
          <Button onClick={download}><Download className="size-4" aria-hidden /> {t("تحميل", "Download")}</Button>
          <Button look="plain" onClick={onClose}>{t("إغلاق", "Close")}</Button>
        </div>
      </div>
    </div>
  );
}
