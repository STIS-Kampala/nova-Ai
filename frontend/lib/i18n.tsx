"use client";

import { createContext, useContext } from "react";
import type { Lang } from "./lang";

const LangContext = createContext<Lang>("ar");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext value={lang}>{children}</LangContext>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

/** `const t = useT(); t("مرحبا", "Hello")` */
export function useT() {
  const lang = useLang();
  return (ar: string, en: string) => (lang === "ar" ? ar : en);
}
