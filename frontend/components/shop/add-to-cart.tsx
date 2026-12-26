"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/lib/cart";
import { useLang, useT } from "@/lib/i18n";
import type { ShopProduct } from "@/lib/types";
import { Quantity } from "./quantity";
import { useShop } from "./shop-context";

export const BRAND_BUTTON =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-(--color-brand) px-6 font-medium text-(--color-on-brand) disabled:opacity-55";

export function AddToCart({ product }: { product: ShopProduct }) {
  const t = useT();
  const lang = useLang();
  const { slug } = useShop();
  const cart = useCart(slug);
  const [quantity, setQuantity] = useState(1);
  const inCart = cart.lines.find((line) => line.product_id === product.id)?.quantity ?? 0;
  if (!product.in_stock) return <p className="font-medium text-bad">{t("نفد المخزون", "Sold out")}</p>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Quantity value={quantity} max={product.max_quantity} onChange={setQuantity} />
      <button
        className={BRAND_BUTTON}
        onClick={() => cart.set(product.id, Math.min(inCart + quantity, product.max_quantity))}
      >
        {t("ضيف للسلة", "Add to cart")}
      </button>
      <span role="status">
        {inCart > 0 && (
          <>
            {t(`في السلة: ${inCart}.`, `In your cart: ${inCart}.`)}{" "}
            <Link href={`/${lang}/s/${slug}/cart`} className="font-medium underline">{t("كمّل الطلب", "Check out")}</Link>
          </>
        )}
      </span>
    </div>
  );
}
