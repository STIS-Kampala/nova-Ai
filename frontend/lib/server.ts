import "server-only";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { Governorate, Shop, TrackedOrder } from "./types";

const BACKEND = process.env.BACKEND_URL ?? "http://localhost:8000";

async function load<T>(path: string): Promise<T> {
  // The owner's login cookie goes along, so owners can preview a store before opening it.
  const cookie = (await headers()).get("cookie") ?? "";
  const response = await fetch(`${BACKEND}/api${path}`, { headers: { cookie } });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`The API answered ${response.status}`);
  return response.json();
}

// cache() means one request per page view, however many components ask.
export const getShop = cache((slug: string) => load<Shop>(`/shop/${encodeURIComponent(slug)}`));
export const getTrackedOrder = cache((token: string) =>
  load<TrackedOrder>(`/track/${encodeURIComponent(token)}`),
);
export const getGovernorates = cache(() => load<Governorate[]>("/governorates"));
