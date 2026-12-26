"use client";

import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  return (
    <main className="mx-auto max-w-lg px-5 py-24 text-center">
      <h1 className="text-2xl">{t("الصفحة مش راضية تفتح", "This page did not load")}</h1>
      <p className="mt-2 mb-6 text-soft">
        {t("حصلت مشكلة عندنا. حاول تاني بعد شوية.", "Something went wrong on our side. Try again shortly.")}
      </p>
      <Button look="plain" onClick={retry}>{t("حاول تاني", "Try again")}</Button>
    </main>
  );
}
