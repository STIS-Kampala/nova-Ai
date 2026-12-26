import Link from "next/link";
import { useLang, useT } from "@/lib/i18n";

/** The AI writes an order's tracking page as a bare address. This shows it as a proper link. */
export function LinkedText({ text }: { text: string }) {
  const t = useT();
  const lang = useLang();
  // Splitting on a pattern with one group puts the order's token at every odd place.
  return text.split(/(?:https?:\/\/[^\s/]+)?\/(?:ar|en)\/track\/([\w-]+)/).map((part, index) =>
    index % 2 ? (
      <Link key={index} href={`/${lang}/track/${part}`} className="font-medium underline">
        {t("صفحة متابعة الطلب", "Order tracking page")}
      </Link>
    ) : (
      part
    ),
  );
}
