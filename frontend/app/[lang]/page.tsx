import { BadgeCheck, Camera, PackageCheck } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/button-class";
import { LanguageSwitch, Logo } from "@/components/ui";

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const points = [
    {
      icon: Camera,
      title: t("من صورة واحدة لصفحة منتج", "From one photo to a product page"),
      text: t(
        "ارفع صورة منتجك الحقيقي. المساعد يكتب الاسم والوصف ويجهّز صور ستوديو من نفس الصورة.",
        "Upload a photo of your real product. The assistant writes the page and makes studio photos from that same photo.",
      ),
    },
    {
      icon: BadgeCheck,
      title: t("ولا حاجة تنزل من غير موافقتك", "Nothing goes live without you"),
      text: t(
        "النشر وتغيير الأسعار والحملات كلها بتستنى موافقتك.",
        "Publishing, price changes and campaigns all wait for your approval.",
      ),
    },
    {
      icon: PackageCheck,
      title: t("مبني على الدفع عند الاستلام", "Built around cash on delivery"),
      text: t(
        "تنبيه للطلبات المشكوك فيها، وسعر محسوب فيه الشحن ونسبة الرفض.",
        "Warnings on doubtful orders, and prices that already count shipping and refusals.",
      ),
    },
  ];
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5">
      <header className="flex items-center justify-between py-4">
        <Logo href={`/${lang}`} />
        <nav className="flex items-center gap-1">
          <LanguageSwitch />
          <Link href={`/${lang}/login`} className={buttonClass("quiet")}>
            {t("دخول", "Log in")}
          </Link>
        </nav>
      </header>
      <main className="flex-1 py-12 sm:py-20">
        <h1 className="max-w-3xl text-4xl leading-tight sm:text-5xl sm:leading-tight">
          {t("احكي عن متجرك، وإحنا نجهّزه معاك.", "Describe your store. We will build it with you.")}
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-soft">
          {t(
            "Nova متجر إلكتروني لمصر، فيه مساعد بيشتغل على المنتجات والطلبات والإعلانات، وأنت صاحب القرار.",
            "Nova is an online store for Egypt with an assistant that works on products, orders and ads while you make the decisions.",
          )}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={`/${lang}/signup`} className={buttonClass()}>
            {t("ابدأ متجرك", "Start your store")}
          </Link>
          <Link href={`/${lang}/signup?role=supplier`} className={buttonClass("plain")}>
            {t("أنا مورّد أو تاجر جملة", "I am a supplier")}
          </Link>
        </div>
        <ul className="mt-20 grid gap-8 border-t border-line pt-10 md:grid-cols-3">
          {points.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon className="size-6 text-nova" aria-hidden />
              <h2 className="mt-3 text-lg">{title}</h2>
              <p className="mt-1 text-soft">{text}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
