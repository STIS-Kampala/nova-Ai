import { Suspense } from "react";
import { AccountGate } from "@/components/account-gate";
import { StoreShell } from "@/components/store-shell";

export default function StoreLayout({ children }: LayoutProps<"/[lang]/dashboard/[storeId]">) {
  return (
    <Suspense>
      <AccountGate role="merchant">
        <StoreShell>{children}</StoreShell>
      </AccountGate>
    </Suspense>
  );
}
