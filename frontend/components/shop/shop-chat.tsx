"use client";

import { MessageCircle, Send, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAction, useGet } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { needsReply } from "@/lib/labels";
import { egp, pick } from "@/lib/lang";
import type { Chat } from "@/lib/types";
import { ErrorNote, Input, Picture } from "../ui";
import { useShop } from "./shop-context";

export function ShopChat() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="fixed end-4 bottom-4 z-10 print:hidden">
      {open ? (
        <ChatWindow onClose={() => setOpen(false)} />
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-(--color-brand) px-5 font-medium text-(--color-on-brand) shadow-lg"
        >
          <MessageCircle className="size-5" aria-hidden /> {t("اسألنا", "Ask us")}
        </button>
      )}
    </div>
  );
}

function ChatWindow({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const shop = useShop();
  const base = `/shop/${shop.slug}/chats`;
  const storageKey = `chat:${shop.slug}`;
  // Only ever rendered after a click, so localStorage is there.
  const [chatId, setChatId] = useState(() => localStorage.getItem(storageKey));
  const { data: chat, mutate, error: loadError } = useGet<Chat>(chatId && `${base}/${chatId}`, { refreshInterval: 8000 });
  const { busy, error, run } = useAction();
  const [text, setText] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const isGone = loadError instanceof ApiError && loadError.status === 404;
  const messageCount = chat?.messages.length;

  useEffect(() => field.current?.focus(), []);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messageCount, busy]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const url = chatId && !isGone ? `${base}/${chatId}` : base;
    const next = await run("send", () => api<Chat>(url, "POST", { text }));
    if (!next) return;
    localStorage.setItem(storageKey, next.id);
    setChatId(next.id);
    setText("");
    if (next.id === chatId) await mutate(next, { revalidate: false });
  }

  return (
    <section
      role="dialog"
      aria-label={t("محادثة مع المتجر", "Chat with the store")}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className="flex h-[min(32rem,calc(100dvh-2rem))] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-xl border border-line bg-card shadow-xl"
    >
      <header className="flex items-center justify-between rounded-t-xl bg-(--color-brand) ps-4 text-(--color-on-brand)">
        <h2 className="text-base">{pick(shop, "name", lang)}</h2>
        <button onClick={onClose} className="grid size-12 place-items-center" aria-label={t("إغلاق", "Close")}><X className="size-5" aria-hidden /></button>
      </header>
      <ul ref={list} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        <li className="text-sm text-soft">
          {t("بيرد عليك مساعد آلي، وصاحب المتجر بيكمل لو احتجت.", "An automated assistant answers, and the store owner steps in when needed.")}
        </li>
        {chat?.messages.map((message) => (
          <li key={message.id} className={`w-fit max-w-[85%] rounded-xl px-3 py-2 ${message.role === "customer" ? "ms-auto bg-(--color-brand) text-(--color-on-brand)" : "bg-page"}`}>
            <p dir="auto" className="break-words whitespace-pre-wrap"><Linked text={message.text} /></p>
            {message.product_ids.map((id) => {
              const product = shop.products.find((item) => item.id === id);
              return (
                product && (
                  <Link key={id} href={`/${lang}/s/${shop.slug}/p/${id}`} className="mt-2 flex items-center gap-2 rounded-lg border border-line bg-card p-2">
                    <Picture id={product.images[0]} alt="" className="size-12 rounded" />
                    <span><span className="block">{pick(product, "title", lang)}</span><span className="block font-semibold">{egp(product.price, lang)}</span></span>
                  </Link>
                )
              );
            })}
          </li>
        ))}
        {busy && <li className="text-soft">{t("بيكتب…", "Typing…")}</li>}
        {chat && needsReply(chat) && !busy && (
          <li className="text-sm text-soft">{t("رسالتك وصلت لصاحب المتجر، وهيرد هنا.", "The store owner has your message and will reply here.")}</li>
        )}
      </ul>
      <form onSubmit={send} className="border-t border-line p-3">
        <ErrorNote error={error} />
        <div className="flex gap-2">
          <Input ref={field} aria-label={t("رسالتك", "Your message")} value={text} maxLength={1500} onChange={(event) => setText(event.target.value)} />
          <button type="submit" disabled={!text.trim() || busy !== ""} className="grid size-11 shrink-0 place-items-center rounded-lg bg-(--color-brand) text-(--color-on-brand) disabled:opacity-55" aria-label={t("إرسال", "Send")}>
            <Send className="size-5 rtl:-scale-x-100" aria-hidden />
          </button>
        </div>
      </form>
    </section>
  );
}

/** Turns this site's own order-tracking links into real links. Other addresses stay plain text. */
function Linked({ text }: { text: string }) {
  const own = `${window.location.origin}/`;
  return text.split(/(https?:\/\/[^\s)]+)/).map((part, index) =>
    part.startsWith(own) ? <a key={index} href={part} className="break-all underline">{part}</a> : part,
  );
}
