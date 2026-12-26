import Link from "next/link";
import { type Lang, egp, pick } from "@/lib/lang";
import type { ShopProduct } from "@/lib/types";
import { Picture } from "../ui";

export function ProductGrid({ products, slug, lang }: { products: ShopProduct[]; slug: string; lang: Lang }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
      {products.map((product) => (
        <li key={product.id}>
          <Link href={`/${lang}/s/${slug}/p/${product.id}`} className="group block">
            <Picture id={product.images[0]} alt="" className="aspect-square w-full rounded-lg" />
            <span className="mt-3 line-clamp-2 block group-hover:underline">{pick(product, "title", lang)}</span>
            <span className="block font-semibold">
              {product.in_stock ? egp(product.price, lang) : lang === "ar" ? "نفد المخزون" : "Sold out"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
