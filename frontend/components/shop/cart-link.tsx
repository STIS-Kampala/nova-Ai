"use client";

import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useCart } from "@/lib/cart";
import { useLang, useT } from "@/lib/i18n";
import { count } from "@/lib/lang";
import { useShop } from "./shop-context";

export function CartLink() {
  const t = useT();
  const lang = useLang();
  const { slug } = useShop();
  const total = useCart(slug).lines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <Link href={`/${lang}/s/${slug}/cart`} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 hover:underline">
      <ShoppingBag className="size-5" aria-hidden /> {t("السلة", "Cart")} {total > 0 && `(${count(total, lang)})`}
    </Link>
  );
}
