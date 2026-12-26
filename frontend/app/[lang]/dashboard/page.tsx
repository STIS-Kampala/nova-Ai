"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AccountGate, LogoutButton } from "@/components/account-gate";
import { Badge, buttonClass, ErrorNote, LanguageSwitch, Loading, Logo, PageTitle } from "@/components/ui";
import { useGet } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { pick } from "@/lib/lang";
import type { Store } from "@/lib/types";

export default function StoresPage() {
  const lang = useLang();
  return (
    <AccountGate role="merchant">
      <div className="mx-auto max-w-3xl px-5 py-4">
        <header className="mb-8 flex items-center justify-between">
          <Logo href={`/${lang}`} />
          <div className="flex">
            <LanguageSwitch />
            <LogoutButton />
          </div>
        </header>
        <StoreList />
      </div>
    </AccountGate>
  );
}

function StoreList() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const { data: stores, error } = useGet<Store[]>("/stores");
  const isNew = stores?.length === 0;
  useEffect(() => {
    if (isNew) router.replace(`/${lang}/dashboard/new`);
  }, [isNew, router, lang]);

  if (error) return <ErrorNote error={error} />;
  if (!stores || isNew) return <Loading />;
  return (
    <>
      <PageTitle
        actions={
          <Link href={`/${lang}/dashboard/new`} className={buttonClass("plain")}>
            <Plus className="size-4" aria-hidden /> {t("متجر جديد", "New store")}
          </Link>
        }
      >
        {t("متاجرك", "Your stores")}
      </PageTitle>
      <ul className="space-y-3">
        {stores.map((store) => (
          <li key={store.id}>
            <Link
              href={`/${lang}/dashboard/${store.id}`}
              className="flex items-center justify-between rounded-xl border border-line bg-card p-5 hover:border-nova"
            >
              <span className="font-display text-lg">{pick(store, "name", lang)}</span>
              <Badge tone={store.is_published ? "good" : "plain"}>
                {store.is_published ? t("مفتوح", "Open") : t("لم يُفتح بعد", "Not open yet")}
              </Badge>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
