"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import useSWR, { type SWRConfiguration } from "swr";
import { api } from "./api";
import type { Governorate, Me, Store } from "./types";

export function useGet<T>(path: string | null, options?: SWRConfiguration<T>) {
  return useSWR<T>(path, (key: string) => api<T>(key), options);
}

export const useMe = () => useGet<Me>("/auth/me");
export const useGovernorates = () => useGet<Governorate[]>("/governorates").data ?? [];

/** The store in the address bar, e.g. /ar/dashboard/<storeId>/orders */
export function useStorePath() {
  return `/stores/${useParams<{ storeId: string }>().storeId}`;
}
export const useStore = () => useGet<Store>(useStorePath());

/** Runs one request at a time and remembers which one is busy and what went wrong. */
export function useAction() {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<unknown>(null);
  async function run<T>(name: string, work: () => Promise<T>): Promise<T | undefined> {
    setBusy(name);
    setError(null);
    try {
      return await work();
    } catch (problem) {
      setError(problem);
    } finally {
      setBusy("");
    }
  }
  return { busy, error, run };
}

/** Collects a form's fields into an object, leaving out nothing. */
export function formValues(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(form)].filter((pair): pair is [string, string] => typeof pair[1] === "string"),
  );
}
