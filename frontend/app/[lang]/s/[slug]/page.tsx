import Link from "next/link";
import { Suspense } from "react";
import { ProductGrid } from "@/components/shop/product-grid";
import { Empty, Loading } from "@/components/ui";
import { type Lang, pick } from "@/lib/lang";
import { getShop } from "@/lib/server";

export const instant = true;

type Props = PageProps<"/[lang]/s/[slug]">;

export default function ShopPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Products {...props} />
    </Suspense>
  );
}

async function Products({ params, searchParams }: Props) {
  const { slug, ...rest } = await params;
  const lang = rest.lang as Lang;
  const wanted = (await searchParams).category;
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const shop = await getShop(slug);
  // Only offer categories that have something in them.
  const used = [...new Set(shop.products.map((product) => product.category).filter(Boolean))];
  const products = wanted ? shop.products.filter((product) => product.category === wanted) : shop.products;
  const chip = (active: boolean) =>
    `inline-flex min-h-11 items-center rounded-lg px-4 whitespace-nowrap ${active ? "bg-(--color-brand) text-(--color-on-brand)" : "border border-field"}`;

  return (
    <>
      <h1 className="mb-8 max-w-2xl text-3xl">{pick(shop, "tagline", lang) || pick(shop, "name", lang)}</h1>
      {used.length > 1 && (
        <nav aria-label={t("الأقسام", "Categories")} className="mb-6 flex gap-2 overflow-x-auto pb-1">
          <Link href={`/${lang}/s/${slug}`} className={chip(!wanted)} aria-current={!wanted ? "page" : undefined}>
            {t("الكل", "All")}
          </Link>
          {used.map((category) => {
            const known = shop.categories.find((item) => item.ar === category || item.en === category);
            return (
              <Link
                key={category}
                href={`/${lang}/s/${slug}?${new URLSearchParams({ category })}`}
                className={chip(wanted === category)}
                aria-current={wanted === category ? "page" : undefined}
              >
                {known?.[lang] || category}
              </Link>
            );
          })}
        </nav>
      )}
      {products.length ? (
        <ProductGrid products={products} slug={slug} lang={lang} />
      ) : (
        <Empty title={t("المنتجات في الطريق.", "Products are on the way.")} />
      )}
    </>
  );
}
