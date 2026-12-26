"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSWRConfig } from "swr";
import { api } from "@/lib/api";
import { formValues, useAction, useGet } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import type { Me } from "@/lib/types";
import { Button, Card, ErrorNote, Field, Input, LanguageSwitch, Logo, Select } from "./ui";

export function AccountForm({ mode }: { mode: "login" | "signup" }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const role = useSearchParams().get("role");
  const { mutate } = useSWRConfig();
  const { busy, error, run } = useAction();
  const isSignup = mode === "signup";
  const { data: rules } = useGet<{ needs_code: boolean }>(isSignup ? "/auth/signup" : null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const user = await run("submit", () =>
      api<Me>(`/auth/${mode}`, "POST", formValues(event.currentTarget)),
    );
    if (!user) return;
    // Forget everything cached for whoever was logged in before.
    await mutate(() => true, undefined, { revalidate: false });
    router.push(`/${lang}/${user.role === "supplier" ? "supplier" : "dashboard"}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 flex items-center justify-between">
        <Logo href={`/${lang}`} />
        <LanguageSwitch />
      </div>
      <Card>
        <h1 className="mb-5 text-2xl">
          {isSignup ? t("حساب جديد", "Create an account") : t("تسجيل الدخول", "Log in")}
        </h1>
        <form onSubmit={submit} className="space-y-4">
          <ErrorNote error={error} />
          {isSignup && (
            <>
              <Field label={t("نوع الحساب", "Account type")}>
                <Select name="role" defaultValue={role === "supplier" ? "supplier" : "merchant"}>
                  <option value="merchant">{t("تاجر: عايز أفتح متجر", "Merchant: I want a store")}</option>
                  <option value="supplier">{t("مورّد: ببيع جملة", "Supplier: I sell wholesale")}</option>
                </Select>
              </Field>
              <Field label={t("الاسم", "Your name")}>
                <Input name="name" autoComplete="name" required maxLength={120} />
              </Field>
            </>
          )}
          <Field label={t("البريد الإلكتروني", "Email")}>
            <Input name="email" type="email" autoComplete="email" dir="ltr" required />
          </Field>
          <Field
            label={t("كلمة السر", "Password")}
            hint={isSignup && t("8 حروف على الأقل", "At least 8 characters")}
          >
            <Input
              name="password"
              type="password"
              dir="ltr"
              autoComplete={isSignup ? "new-password" : "current-password"}
              minLength={isSignup ? 8 : undefined}
              required
            />
          </Field>
          {rules?.needs_code && (
            <Field
              label={t("كود التسجيل", "Sign-up code")}
              hint={t("الموقع في مرحلة التجربة. اطلب الكود من صاحبه.", "This site is being tested. Ask its owner for the code.")}
            >
              <Input name="code" dir="ltr" autoComplete="off" required maxLength={100} />
            </Field>
          )}
          <Button type="submit" busy={busy !== ""} className="w-full">
            {isSignup ? t("إنشاء الحساب", "Create account") : t("دخول", "Log in")}
          </Button>
        </form>
      </Card>
      <p className="mt-5 text-center">
        {isSignup ? t("عندك حساب؟", "Already have an account?") : t("أول مرة هنا؟", "New here?")}{" "}
        <Link href={`/${lang}/${isSignup ? "login" : "signup"}`} className="text-nova underline">
          {isSignup ? t("سجّل الدخول", "Log in") : t("اعمل حساب", "Create an account")}
        </Link>
      </p>
    </main>
  );
}
