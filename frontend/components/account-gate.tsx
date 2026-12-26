"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api, ApiError } from "@/lib/api";
import { useMe } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import type { Me } from "@/lib/types";
import { Button, ErrorNote, Loading } from "./ui";

/** Sends visitors to the login page. The API checks access itself; this is only navigation. */
export function AccountGate({ role, children }: { role: Me["role"]; children: React.ReactNode }) {
  const { data: me, error } = useMe();
  const router = useRouter();
  const lang = useLang();
  const loggedOut = error instanceof ApiError && error.code === "login_required";
  const wrongRole = me !== undefined && me.role !== role;

  useEffect(() => {
    if (loggedOut) router.replace(`/${lang}/login`);
    if (wrongRole) router.replace(`/${lang}/${me.role === "supplier" ? "supplier" : "dashboard"}`);
  }, [loggedOut, wrongRole, me, router, lang]);

  if (error && !loggedOut)
    return (
      <div className="p-6">
        <ErrorNote error={error} />
      </div>
    );
  if (!me || wrongRole)
    return (
      <div className="p-6">
        <Loading />
      </div>
    );
  return children;
}

export function LogoutButton() {
  const t = useT();
  const lang = useLang();
  return (
    <Button
      look="quiet"
      onClick={async () => {
        await api("/auth/logout", "POST").catch(() => null);
        // A full load clears every cached answer from memory.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/${lang}`);
      }}
    >
      {t("خروج", "Log out")}
    </Button>
  );
}
