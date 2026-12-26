import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CartLink } from "@/components/shop/cart-link";
import { ShopChat } from "@/components/shop/shop-chat";
import { ShopProvider } from "@/components/shop/shop-context";
import { LanguageSwitch, Loading } from "@/components/ui";
import { textOn } from "@/lib/color";
import { type Lang, egp, pick } from "@/lib/lang";
import { getShop } from "@/lib/server";

type Props = LayoutProps<"/[lang]/s/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const shop = await getShop(slug);
  const name = pick(shop, "name", lang as Lang);
  return {
    title: { absolute: name, template: `%s · ${name}` },
    description: pick(shop, "tagline", lang as Lang),
    openGraph: { siteName: name },
    // A store that is not open yet is only visible to its owner.
    robots: shop.is_published ? undefined : { index: false },
  };
}

export default function ShopLayout(props: Props) {
  return (
    <Suspense fallback={<div className="p-6"><Loading /></div>}>
      <ShopFrame {...props} />
    </Suspense>
  );
}

async function ShopFrame({ params, children }: Props) {
  const { slug, ...rest } = await params;
  const lang = rest.lang as Lang;
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const shop = await getShop(slug);
  const brand = {
    "--color-brand": shop.primary_color,
    "--color-on-brand": textOn(shop.primary_color),
    "--color-accent": shop.accent_color,
  } as React.CSSProperties;

  return (
    <ShopProvider shop={shop}>
      <div style={brand} className="flex min-h-dvh flex-col bg-card">
        {!shop.is_published && (
          <p className="bg-wait-wash px-4 py-2 text-center text-wait-ink">
            {t("معاينة: المتجر لسه مش مفتوح للعملاء.", "Preview: customers cannot see this store yet.")}
          </p>
        )}
        <header className="border-b-4 border-(--color-accent) bg-(--color-brand) text-(--color-on-brand)">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2">
            <Link href={`/${lang}/s/${slug}`} className="font-display text-xl font-bold">
              {pick(shop, "name", lang)}
            </Link>
            <div className="flex items-center">
              <LanguageSwitch />
              <CartLink />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-line bg-page">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 pt-10 pb-24 md:grid-cols-3">
            {pick(shop, "about", lang) && (
              <div>
                <h2 className="mb-2 text-base">{t("عن المتجر", "About us")}</h2>
                <p className="whitespace-pre-wrap">{pick(shop, "about", lang)}</p>
              </div>
            )}
            <div>
              <h2 className="mb-2 text-base">{t("التوصيل والاسترجاع", "Delivery and returns")}</h2>
              <ul className="space-y-1">
                <li>
                  {t("التوصيل:", "Delivery:")} {egp(shop.shipping_fee, lang)} {t("(يختلف حسب المحافظة)", "(varies by governorate)")}
                </li>
                {shop.free_shipping_over !== null && (
                  <li>{t("مجاني من", "Free from")} {egp(shop.free_shipping_over, lang)}</li>
                )}
                <li>
                  {t(
                    `الاستبدال والاسترجاع خلال ${shop.return_window_days} يوم من الاستلام، ما عدا المنتجات المستثناة بالقانون.`,
                    `Exchange or return within ${shop.return_window_days} days of delivery, except goods excluded by law.`,
                  )}
                </li>
              </ul>
            </div>
            <div>
              <h2 className="mb-2 text-base">{t("تواصل معنا", "Contact us")}</h2>
              <ul className="space-y-1">
                {shop.phone && (
                  <li><a className="underline" href={`tel:${shop.phone}`} dir="ltr">{shop.phone}</a></li>
                )}
                {shop.whatsapp && (
                  <li><a className="underline" href={`https://wa.me/2${shop.whatsapp}`}>{t("واتساب", "WhatsApp")}</a></li>
                )}
                {shop.address && <li>{shop.address}</li>}
              </ul>
            </div>
          </div>
        </footer>
        {shop.is_published && <ShopChat />}
      </div>
    </ShopProvider>
  );
}
