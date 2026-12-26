"use client";

import { Languages, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps, ReactNode } from "react";
import { errorText } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { buttonClass, type ButtonLook } from "./button-class";

export { buttonClass };

export function Button({
  look,
  busy = false,
  className = "",
  children,
  disabled,
  type = "button",
  ...props
}: ComponentProps<"button"> & { look?: ButtonLook; busy?: boolean }) {
  return (
    <button
      type={type}
      className={`${buttonClass(look)} ${className}`}
      disabled={disabled || busy}
      aria-busy={busy}
      {...props}
    >
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

const CONTROL =
  "w-full min-h-11 rounded-lg border border-field bg-card px-3 py-2 text-base text-ink placeholder:text-soft disabled:bg-page";

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-soft">{hint}</span>}
    </label>
  );
}
export const Input = ({ className = "", ...props }: ComponentProps<"input">) => (
  <input className={`${CONTROL} ${className}`} {...props} />
);
export const TextArea = ({ className = "", ...props }: ComponentProps<"textarea">) => (
  <textarea className={`${CONTROL} ${className}`} rows={3} {...props} />
);
export const Select = ({ className = "", ...props }: ComponentProps<"select">) => (
  <select className={`${CONTROL} ${className}`} {...props} />
);

export function Card({ className = "", ...props }: ComponentProps<"section">) {
  return <section className={`rounded-xl border border-line bg-card p-5 ${className}`} {...props} />;
}

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl">{children}</h1>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const TONES = {
  plain: "bg-line/60 text-ink",
  good: "bg-nova-wash text-nova-dark",
  wait: "bg-wait-wash text-wait-ink",
  bad: "bg-bad-wash text-bad",
};
export type Tone = keyof typeof TONES;

export function Badge({ tone = "plain", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-medium whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function Note({ tone = "plain", children }: { tone?: Tone; children: ReactNode }) {
  return <div className={`rounded-lg px-4 py-3 ${TONES[tone]}`}>{children}</div>;
}

export function ErrorNote({ error }: { error: unknown }) {
  const lang = useLang();
  if (!error) return null;
  return (
    <div role="alert" className={`rounded-lg px-4 py-3 ${TONES.bad}`}>
      {errorText(error, lang)}
    </div>
  );
}

export function Loading() {
  const t = useT();
  return (
    <div role="status" className="flex items-center gap-2 py-10 text-soft">
      <LoaderCircle className="size-5 animate-spin" aria-hidden />
      {t("جارٍ التحميل…", "Loading…")}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-field px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-2 text-soft">{children}</div>}
    </div>
  );
}

/** Photos come from our own API in two ready-made sizes, so next/image has nothing to add. */
export function Picture({
  id,
  alt,
  size = "small",
  className = "",
  ...props
}: { id: string; alt: string; size?: "small" | "full" } & Omit<ComponentProps<"img">, "id">) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/media/${id}?size=${size}`}
      alt={alt}
      loading={size === "small" ? "lazy" : undefined}
      className={`bg-page object-cover ${className}`}
      {...props}
    />
  );
}

export function LanguageSwitch({ className = "" }: { className?: string }) {
  const lang = useLang();
  const other = lang === "ar" ? "en" : "ar";
  const path = usePathname().replace(/^\/(ar|en)(?=\/|$)/, `/${other}`);
  return (
    // A full page load, because the text direction is set on <html> by the server.
    <a
      href={path}
      lang={other}
      className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 hover:underline ${className}`}
    >
      <Languages className="size-4" aria-hidden />
      {other === "ar" ? "العربية" : "English"}
    </a>
  );
}

export function Logo({ href }: { href: string }) {
  return (
    <Link href={href} className="font-display text-xl font-bold text-nova">
      Nova
    </Link>
  );
}
