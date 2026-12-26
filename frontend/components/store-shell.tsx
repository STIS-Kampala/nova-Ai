"use client";

import {
  ChartNoAxesColumn, ExternalLink, Megaphone, MessageCircle, Package, Settings, ShoppingBag, Sparkles, Warehouse,
} from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useStore } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { pick } from "@/lib/lang";
import { LogoutButton } from "./account-gate";
import { ErrorNote, LanguageSwitch, Loading, Logo } from "./ui";

export function StoreShell({ children }: { children: React.ReactNode }) {
  const t = useT();
  const lang = useLang();
  const path = usePathname();
  const { storeId } = useParams<{ storeId: string }>();
  const { data: store, error } = useStore();
  const base = `/${lang}/dashboard/${storeId}`;
  const links = [
    { href: base, icon: Sparkles, label: t("المساعد", "Assistant") },
    { href: `${base}/products`, icon: Package, label: t("المنتجات", "Products") },
    { href: `${base}/orders`, icon: ShoppingBag, label: t("الطلبات", "Orders") },
    { href: `${base}/messages`, icon: MessageCircle, label: t("الرسائل", "Messages") },
    { href: `${base}/marketing`, icon: Megaphone, label: t("الإعلانات", "Ads") },
    { href: `${base}/insights`, icon: ChartNoAxesColumn, label: t("الأرقام", "Numbers") },
    { href: `${base}/suppliers`, icon: Warehouse, label: t("الموردين", "Suppliers") },
    { href: `${base}/settings`, icon: Settings, label: t("الإعدادات", "Settings") },
  ];

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr] print:block">
      <aside className="border-b border-line bg-card lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-e lg:border-b-0 print:hidden">
        <div className="flex items-center justify-between gap-3 px-4 pt-3 lg:block lg:pt-6">
          <Logo href={`/${lang}/dashboard`} />
          {store && (
            <a
              href={`/${lang}/s/${store.slug}`}
              target="_blank"
              className="flex min-h-11 items-center gap-2 font-medium hover:underline"
            >
              <span className="truncate">{pick(store, "name", lang)}</span>
              <ExternalLink className="size-4 shrink-0" aria-label={t("افتح المتجر", "Open the store")} />
            </a>
          )}
        </div>
        <nav aria-label={t("القائمة", "Menu")} className="overflow-x-auto px-2 py-2 lg:flex-1">
          <ul className="flex gap-1 lg:block lg:space-y-1">
            {links.map(({ href, icon: Icon, label }) => {
              const active = href === base ? path === base : path.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-2 rounded-lg px-3 whitespace-nowrap ${
                      active ? "bg-nova text-white" : "hover:bg-nova-wash"
                    }`}
                  >
                    <Icon className="size-5" aria-hidden />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="hidden border-t border-line px-2 py-2 lg:flex lg:flex-wrap">
          <LanguageSwitch />
          <LogoutButton />
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 print:p-0">
        {error ? <ErrorNote error={error} /> : store ? children : <Loading />}
        <div className="mt-10 flex border-t border-line pt-2 lg:hidden print:hidden">
          <LanguageSwitch />
          <LogoutButton />
        </div>
      </main>
    </div>
  );
}
