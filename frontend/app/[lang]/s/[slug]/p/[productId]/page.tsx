import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddToCart } from "@/components/shop/add-to-cart";
import { Gallery } from "@/components/shop/gallery";
import { ProductGrid } from "@/components/shop/product-grid";
import { Loading } from "@/components/ui";
import { type Lang, egp, pick } from "@/lib/lang";
import { getShop } from "@/lib/server";

export const instant = true;

type Props = PageProps<"/[lang]/s/[slug]/p/[productId]">;

async function find(params: Props["params"]) {
  const { slug, productId, ...rest } = await params;
  const shop = await getShop(slug);
  const product = shop.products.find((item) => item.id === productId);
  if (!product) notFound();
  return { slug, lang: rest.lang as Lang, shop, product };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, product } = await find(params);
  const description = `${egp(product.price, lang)} · ${pick(product, "description", lang)}`.slice(0, 160);
  // This is the card people see when the link is shared on WhatsApp or Facebook.
  return {
    title: pick(product, "title", lang),
    description,
    openGraph: {
      title: pick(product, "title", lang),
      description,
      images: product.images.slice(0, 1).map((id) => `/api/media/${id}`),
    },
  };
}

export default function ShopProductPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: Pick<Props, "params">) {
  const { slug, lang, shop, product } = await find(params);
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const others = shop.products
    .filter((item) => item.id !== product.id && item.category === product.category)
    .slice(0, 4);
  return (
    <>
      <div className="grid gap-8 md:grid-cols-2">
        <Gallery images={product.images} name={pick(product, "title", lang)} />
        <div>
          <h1 className="text-3xl">{pick(product, "title", lang)}</h1>
          <p className="mt-2 text-2xl font-semibold">{egp(product.price, lang)}</p>
          <div className="my-6"><AddToCart product={product} /></div>
          <p className="whitespace-pre-wrap">{pick(product, "description", lang)}</p>
          {product.specs.length > 0 && (
            <dl className="mt-6 divide-y divide-line border-y border-line">
              {product.specs.map((spec) => (
                <div key={spec.name_ar} className="flex justify-between gap-4 py-2">
                  <dt className="text-soft">{pick(spec, "name", lang)}</dt>
                  <dd className="text-end">{pick(spec, "value", lang)}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-6 text-soft">
            {t("ادفع عند الاستلام.", "Pay on delivery.")}{" "}
            {t(`استبدال أو استرجاع خلال ${shop.return_window_days} يوم.`, `Exchange or return within ${shop.return_window_days} days.`)}
          </p>
        </div>
      </div>
      {others.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-4 text-xl">{t("من نفس القسم", "From the same category")}</h2>
          <ProductGrid products={others} slug={slug} lang={lang} />
        </section>
      )}
    </>
  );
}
