import { Suspense } from "react";
import { Checkout } from "@/components/shop/checkout";
import { Loading } from "@/components/ui";
import { getGovernorates } from "@/lib/server";

export const instant = true;

export const metadata = { robots: { index: false } };

export default function CartPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CheckoutWithPlaces />
    </Suspense>
  );
}

async function CheckoutWithPlaces() {
  return <Checkout places={await getGovernorates()} />;
}
