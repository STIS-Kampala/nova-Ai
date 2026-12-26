import type { Tone } from "@/components/ui";
import type { Chat, OrderStatus } from "./types";

type Label = [ar: string, en: string];

export const ORDER_STATUS: Record<OrderStatus, { text: Label; tone: Tone }> = {
  new: { text: ["جديد", "New"], tone: "wait" },
  confirmed: { text: ["مؤكد", "Confirmed"], tone: "good" },
  shipped: { text: ["في الشحن", "Shipped"], tone: "good" },
  delivered: { text: ["اتسلّم", "Delivered"], tone: "good" },
  refused: { text: ["رفض الاستلام", "Refused"], tone: "bad" },
  cancelled: { text: ["ملغي", "Cancelled"], tone: "plain" },
  returned: { text: ["مرتجع", "Returned"], tone: "bad" },
};

export const CHANNELS: Record<string, Label> = {
  store: ["المتجر", "Store"],
  whatsapp: ["واتساب", "WhatsApp"],
  facebook: ["فيسبوك", "Facebook"],
  instagram: ["انستجرام", "Instagram"],
  tiktok: ["تيك توك", "TikTok"],
  phone: ["تليفون", "Phone"],
};

export const RISKS: Record<string, Label> = {
  refused_before: ["رفض استلام طلب قبل كده", "Refused a delivery before"],
  possible_duplicate: ["ممكن يكون طلب مكرر", "Possible duplicate"],
  many_open_orders: ["عنده 3 طلبات مفتوحة أو أكتر", "Has 3 or more open orders"],
  short_address: ["العنوان ناقص", "Address looks incomplete"],
};

export const PLATFORMS: Record<string, Label> = {
  facebook: ["فيسبوك", "Facebook"],
  instagram: ["انستجرام", "Instagram"],
  tiktok: ["تيك توك", "TikTok"],
};

/** The owner still has to write back: the assistant stepped aside and the customer spoke last. */
export const needsReply = (chat: Chat) =>
  chat.waiting_for_owner && chat.messages.at(-1)?.role !== "owner";
