import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderTracker } from "@/components/shop/order-tracker";
import { Loading } from "@/components/ui";
import { getTrackedOrder } from "@/lib/server";

export const instant = true;

type Props = PageProps<"/[lang]/track/[token]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const isArabic = (await params).lang === "ar";
  return {
    title: { absolute: isArabic ? "متابعة الطلب" : "Track your order" },
    robots: { index: false },
    // The address is the key to this page, so it is never passed on to other sites.
    referrer: "no-referrer",
  };
}

export default function TrackPage(props: Props) {
  return (
    <Suspense fallback={<div className="p-6"><Loading /></div>}>
      <Tracker {...props} />
    </Suspense>
  );
}

async function Tracker({ params, searchParams }: Props) {
  const { token } = await params;
  const isNew = (await searchParams).new === "1";
  return <OrderTracker token={token} initial={await getTrackedOrder(token)} isNew={isNew} />;
}
