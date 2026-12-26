"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { MISSING } from "@/lib/api";
import { useGet, useMe, useStore, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { needsReply } from "@/lib/labels";
import { count, egp } from "@/lib/lang";
import type { Chat, Order, Product } from "@/lib/types";
import { Card } from "./ui";

/** What needs the owner today, and the launch plan until the store opens. */
export function TodayPanel() {
  const t = useT();
  const lang = useLang();
  const path = useStorePath();
  const { storeId } = useParams<{ storeId: string }>();
  const { data: me } = useMe();
  const { data: store } = useStore();
  const { data: orders } = useGet<Order[]>(`${path}/orders?status=new`);
  const { data: products } = useGet<Product[]>(`${path}/products`);
  const { data: chats } = useGet<Chat[]>(`${path}/chats`);
  if (!store) return null;

  const base = `/${lang}/dashboard/${storeId}`;
  const onSale = products?.filter((product) => product.status === "published") ?? [];
  const low = onSale.filter((product) => product.stock <= product.low_stock_at);
  const waiting = chats?.filter(needsReply) ?? [];
  const todo = [
    { n: orders?.length ?? 0, label: t("طلبات جديدة", "New orders"), href: `${base}/orders` },
    { n: waiting.length, label: t("عملاء مستنيين رد", "Customers waiting"), href: `${base}/messages` },
    { n: low.length, label: t("منتجات قربت تخلص", "Products running low"), href: `${base}/products` },
  ];
  const plan = store.launch_plan;
  const missing = [
    ...(store.phone ? [] : [{ key: "phone", href: `${base}/settings` }]),
    ...(products && !onSale.length ? [{ key: "published_product", href: `${base}/products` }] : []),
  ];

  return (
    <aside className="space-y-4">
      <Card>
        <h2 className="mb-3 text-lg">{t("النهارده", "Today")}</h2>
        <ul className="divide-y divide-line">
          {todo.map(({ n, label, href }) => (
            <li key={href}>
              <Link href={href} className="flex min-h-11 items-center justify-between hover:underline">
                {label}
                <span className={`text-lg font-semibold ${n ? "text-ink" : "text-soft"}`}>
                  {count(n, lang)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      {!store.is_published && (
        <Card>
          <h2 className="mb-2 text-lg">{t("قبل ما تفتح المتجر", "Before you open")}</h2>
          {missing.length ? (
            <ul className="list-inside list-disc space-y-1">
              {missing.map(({ key, href }) => (
                <li key={key}>
                  <Link href={href} className="text-nova underline">
                    {MISSING[key][lang === "ar" ? 0 : 1]}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Link href={`${base}/settings`} className="text-nova underline">
              {t("كل حاجة جاهزة. افتح المتجر من الإعدادات", "All set. Open the store in Settings")}
            </Link>
          )}
        </Card>
      )}
      {plan && (
        <Card>
          <h2 className="mb-2 text-lg">{t("خطة البداية", "Launch plan")}</h2>
          <ol className="list-inside list-decimal space-y-1 text-sm">
            {plan.first_steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {plan.allocation.length > 0 && (
            <dl className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
              {plan.allocation.map((part) => (
                <div key={part.purpose} className="flex justify-between gap-3">
                  <dt>{part.purpose}</dt>
                  <dd className="font-medium whitespace-nowrap">{egp(part.amount, lang)}</dd>
                </div>
              ))}
            </dl>
          )}
          {plan.product_ideas.length > 0 && (
            <ul className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
              {plan.product_ideas.map((idea) => (
                <li key={idea.name}>
                  <span className="font-medium">{idea.name}</span>
                  <span className="block text-soft">{idea.why}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {me?.ai_ready && (
        <p className="px-1 text-sm text-soft">
          {t("رصيد الذكاء الاصطناعي هذا الشهر:", "AI credits this month:")}{" "}
          {count(me.credits_used, lang)} / {count(me.credits_limit, lang)}
        </p>
      )}
    </aside>
  );
}
