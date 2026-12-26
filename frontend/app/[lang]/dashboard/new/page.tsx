"use client";

import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { AccountGate, LogoutButton } from "@/components/account-gate";
import { Button, Card, ErrorNote, Field, Input, LanguageSwitch, Logo, Note, TextArea } from "@/components/ui";
import { api } from "@/lib/api";
import { formValues, useAction, useMe } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import type { Store } from "@/lib/types";

export default function NewStorePage() {
  const lang = useLang();
  return (
    <AccountGate role="merchant">
      <div className="mx-auto max-w-2xl px-5 py-4">
        <header className="mb-8 flex items-center justify-between">
          <Logo href={`/${lang}`} />
          <div className="flex">
            <LanguageSwitch />
            <LogoutButton />
          </div>
        </header>
        <NewStore />
      </div>
    </AccountGate>
  );
}

function NewStore() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const { data: me } = useMe();
  const { busy, error, run } = useAction();

  async function create(event: React.FormEvent<HTMLFormElement>, name: string, path: string) {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    const store = await run(name, () => api<Store>(path, "POST", values));
    if (store) router.push(`/${lang}/dashboard/${store.id}`);
  }

  return (
    <main className="space-y-6">
      <h1 className="text-3xl">{t("عايز تبيع إيه؟", "What do you want to sell?")}</h1>
      <ErrorNote error={error} />
      <Card>
        <form onSubmit={(event) => create(event, "build", "/stores/build")} className="space-y-4">
          <Field
            label={t("اوصف متجرك بكلامك", "Describe your store in your own words")}
            hint={t(
              "اكتب بتبيع إيه، ولمين، وميزانيتك. المتجر مش هيظهر للناس غير لما تفتحه بنفسك.",
              "Say what you sell, who for, and your budget. Nobody sees the store until you open it.",
            )}
          >
            <TextArea
              name="idea"
              rows={5}
              required
              minLength={10}
              maxLength={2000}
              disabled={!me?.ai_ready}
              placeholder={t(
                "عايز متجر ساعات في مصر لسن 18 لـ 35، والميزانية 50,000 جنيه",
                "An online watch store in Egypt for ages 18 to 35, with a budget of EGP 50,000",
              )}
            />
          </Field>
          {me && !me.ai_ready && (
            <Note tone="wait">
              {t(
                "الذكاء الاصطناعي لسه مش متوصل على الخادم ده. ابدأ يدوي من تحت.",
                "AI is not connected on this server yet. Start by hand below.",
              )}
            </Note>
          )}
          <Button type="submit" busy={busy === "build"} disabled={!me?.ai_ready || busy !== ""}>
            <Sparkles className="size-4" aria-hidden />
            {busy === "build"
              ? t("بنجهّز الاسم والهوية والخطة…", "Preparing the name, look and plan…")
              : t("جهّز المتجر", "Build my store")}
          </Button>
        </form>
      </Card>
      <Card>
        <h2 className="mb-4 text-lg">{t("أو ابدأ بالاسم بس", "Or start with just a name")}</h2>
        <form
          onSubmit={(event) => create(event, "manual", "/stores")}
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label={t("اسم المتجر بالعربي", "Store name in Arabic")}>
            <Input name="name_ar" dir="rtl" required maxLength={80} />
          </Field>
          <Field
            label={t("الاسم بالإنجليزي", "Store name in English")}
            hint={t("بيظهر في رابط المتجر", "Used in the store's web address")}
          >
            <Input name="name_en" dir="ltr" required maxLength={80} />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" look="plain" busy={busy === "manual"} disabled={busy !== ""}>
              {t("إنشاء المتجر", "Create store")}
            </Button>
          </div>
        </form>
      </Card>
    </main>
  );
}
