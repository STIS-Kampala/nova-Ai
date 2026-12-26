import { egp } from "@/lib/lang";
import type { Order, Store } from "@/lib/types";

/** Only visible on paper. Always Arabic, because the courier reads it. */
export function Waybill({ order, store, governorate }: { order: Order; store: Store; governorate: string }) {
  const due = order.payment_method === "cod" && !order.is_paid ? order.total : 0;
  return (
    <div dir="rtl" lang="ar" className="hidden border-2 border-black p-6 text-black print:block">
      <div className="flex justify-between border-b-2 border-black pb-3">
        <div>
          <p className="text-xl font-bold">{store.name_ar}</p>
          <p>{store.address}</p>
          <p><bdi dir="ltr">{store.phone}</bdi></p>
        </div>
        <div className="text-end">
          <p className="text-2xl font-bold">#{order.number}</p>
          <p>{order.courier}</p>
          <p><bdi dir="ltr">{order.tracking_number}</bdi></p>
        </div>
      </div>
      <div className="space-y-1 border-b-2 border-black py-4 text-lg">
        <p className="font-bold">إلى: {order.customer_name}</p>
        <p><bdi dir="ltr">{order.phone}</bdi></p>
        <p>{governorate}، {order.city}، {order.address}</p>
        {order.note && <p>ملاحظات: {order.note}</p>}
      </div>
      <ul className="py-4">
        {order.items.map((item, index) => <li key={index}>{item.title_ar} × {item.quantity}</li>)}
      </ul>
      <p className="border-t-2 border-black pt-3 text-2xl font-bold">المطلوب تحصيله: {egp(due, "ar")}</p>
    </div>
  );
}
