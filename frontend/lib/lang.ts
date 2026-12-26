export type Lang = "ar" | "en";

export const LANGS: Lang[] = ["ar", "en"];

export function isLang(value: string): value is Lang {
  return value === "ar" || value === "en";
}

/** Reads the Arabic or English side of a record such as { title_ar, title_en }. */
export function pick(record: object, field: string, lang: Lang): string {
  const values = record as Record<string, unknown>;
  return String(values[`${field}_${lang}`] || values[`${field}_ar`] || "");
}

const LOCALE = { ar: "ar-EG-u-nu-latn", en: "en-GB" };

export function egp(amount: number, lang: Lang): string {
  const number = new Intl.NumberFormat(LOCALE[lang], {
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
  return lang === "ar" ? `${number} ج.م` : `EGP ${number}`;
}

export function count(value: number, lang: Lang): string {
  return new Intl.NumberFormat(LOCALE[lang]).format(value);
}

/** "1 day", "3 days", and the matching Arabic forms. */
export function days(value: number, lang: Lang): string {
  if (lang === "en") return value === 1 ? "1 day" : `${count(value, lang)} days`;
  if (value === 1) return "يوم واحد";
  if (value === 2) return "يومين";
  return `${count(value, lang)} ${value >= 3 && value <= 10 ? "أيام" : "يوم"}`;
}

/** Always Cairo time, so the server and the browser print the same thing. */
export function date(value: string, lang: Lang, withTime = false): string {
  return new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "short",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : { year: "numeric" }),
  }).format(new Date(value));
}
