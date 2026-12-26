"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { useLang, useT } from "@/lib/i18n";

export default function NotFound() {
  const t = useT();
  return (
    <main className="mx-auto max-w-lg px-5 py-24 text-center">
      <h1 className="text-2xl">{t("الصفحة دي مش موجودة", "This page does not exist")}</h1>
      <p className="mt-2 mb-6 text-soft">
        {t("ممكن الرابط اتغير، أو المتجر مش مفتوح دلوقتي.", "The link may have changed, or the store is not open right now.")}
      </p>
      <Link href={`/${useLang()}`} className={buttonClass("plain")}>{t("الرئيسية", "Home page")}</Link>
    </main>
  );
}
