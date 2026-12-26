"use client";

import { createContext, useContext, useEffect } from "react";
import { rememberCampaign } from "@/lib/cart";
import type { Shop } from "@/lib/types";

const ShopContext = createContext<Shop | null>(null);

export function ShopProvider({ shop, children }: { shop: Shop; children: React.ReactNode }) {
  useEffect(() => rememberCampaign(shop.slug), [shop.slug]);
  return <ShopContext value={shop}>{children}</ShopContext>;
}

export function useShop(): Shop {
  const shop = useContext(ShopContext);
  if (!shop) throw new Error("useShop is only for pages inside a shop");
  return shop;
}
