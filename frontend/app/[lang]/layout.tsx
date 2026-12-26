import type { Metadata } from "next";
import { Alexandria, IBM_Plex_Sans_Arabic } from "next/font/google";
import { notFound } from "next/navigation";
import { LangProvider } from "@/lib/i18n";
import { isLang, LANGS } from "@/lib/lang";
import "../globals.css";

const body = IBM_Plex_Sans_Arabic({
  variable: "--font-body",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600"],
});
const heading = Alexandria({ variable: "--font-heading", subsets: ["arabic", "latin"] });

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const isArabic = (await params).lang === "ar";
  return {
    // Render fills in RENDER_EXTERNAL_URL by itself. SITE_URL is for your own domain.
    metadataBase: new URL(
      process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000",
    ),
    title: { default: "Nova", template: "%s · Nova" },
    description: isArabic
      ? "متجر إلكتروني لمصر بمساعد ذكي يجهّز الشغل، وأنت توافق."
      : "An online store for Egypt with an assistant that prepares the work for you to approve.",
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <html
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      className={`${body.variable} ${heading.variable} antialiased`}
    >
      <body>
        <LangProvider lang={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
