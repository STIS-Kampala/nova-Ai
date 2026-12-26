"use client";

import { useSyncExternalStore } from "react";

export type CartLine = { product_id: string; quantity: number };
type Cart = {
  /** Sent with the order. The same key twice means the same order, so a retry never doubles it. */
  key: string;
  lines: CartLine[];
};

const EMPTY: Cart = { key: "", lines: [] };
const CHANGED = "nova-cart";
let cached: { raw: string | null; cart: Cart } = { raw: null, cart: EMPTY };

function read(slug: string): Cart {
  const raw = localStorage.getItem(`cart:${slug}`);
  if (raw !== cached.raw) {
    try {
      cached = { raw, cart: raw ? JSON.parse(raw) : EMPTY };
    } catch {
      cached = { raw, cart: EMPTY };
    }
  }
  return cached.cart;
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange); // another tab
  window.addEventListener(CHANGED, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

export function useCart(slug: string) {
  const cart = useSyncExternalStore(subscribe, () => read(slug), () => EMPTY);
  function save(lines: CartLine[]) {
    localStorage.setItem(`cart:${slug}`, JSON.stringify({ key: crypto.randomUUID(), lines }));
    window.dispatchEvent(new Event(CHANGED));
  }
  /** Sets how many of a product are in the cart. Zero removes it. */
  function set(productId: string, quantity: number) {
    const others = cart.lines.filter((line) => line.product_id !== productId);
    const index = cart.lines.findIndex((line) => line.product_id === productId);
    if (quantity > 0)
      others.splice(index < 0 ? others.length : index, 0, { product_id: productId, quantity });
    save(others);
  }
  return { ...cart, set, clear: () => save([]) };
}

const CAMPAIGN_DAYS = 7;

/** Remembers the ad a visitor came from, so the order can be counted for it. */
export function rememberCampaign(slug: string) {
  const code = new URLSearchParams(window.location.search).get("c");
  if (code) localStorage.setItem(`campaign:${slug}`, JSON.stringify({ code: code.slice(0, 12), at: Date.now() }));
}

export function currentCampaign(slug: string): string {
  try {
    const saved = JSON.parse(localStorage.getItem(`campaign:${slug}`) ?? "null");
    return saved && Date.now() - saved.at < CAMPAIGN_DAYS * 86_400_000 ? saved.code : "";
  } catch {
    return "";
  }
}
