"use client";

import { useState } from "react";
import { LinkedText } from "@/components/linked-text";
import { Badge, Button, Card, Empty, ErrorNote, Loading, PageTitle, TextArea } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction, useGet, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { needsReply } from "@/lib/labels";
import { date } from "@/lib/lang";
import type { Chat } from "@/lib/types";

export default function MessagesPage() {
  const t = useT();
  const lang = useLang();
  const path = `${useStorePath()}/chats`;
  const { data: chats, error, mutate } = useGet<Chat[]>(path, { refreshInterval: 10_000 });
  const [openId, setOpenId] = useState<string | null>(null);
  const open = chats?.find((chat) => chat.id === openId) ?? chats?.[0];
  return (
    <>
      <PageTitle>{t("رسائل العملاء", "Customer messages")}</PageTitle>
      <ErrorNote error={error} />
      {!chats && !error && <Loading />}
      {chats?.length === 0 && (
        <Empty title={t("مفيش رسائل لسه", "No messages yet")}>
          {t("أسئلة الزوار من متجرك بتوصل هنا.", "Questions from visitors to your store arrive here.")}
        </Empty>
      )}
      {open && (
        <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
          <ul className="space-y-2">
            {chats?.map((chat) => (
              <li key={chat.id}>
                <button
                  onClick={() => setOpenId(chat.id)}
                  aria-pressed={chat.id === open.id}
                  className={`w-full rounded-lg border bg-card p-3 text-start ${chat.id === open.id ? "border-nova" : "border-line"}`}
                >
                  <span className="block truncate">{chat.messages.at(-1)?.text}</span>
                  <span className="mt-1 flex items-center justify-between text-sm text-soft">
                    {chat.updated_at && date(chat.updated_at, lang, true)}
                    {needsReply(chat) && <Badge tone="wait">{t("مستني ردك", "Waiting for you")}</Badge>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Conversation key={open.id} chat={open} path={path} onChange={() => mutate()} />
        </div>
      )}
    </>
  );
}

function Conversation({ chat, path, onChange }: { chat: Chat; path: string; onChange: () => void }) {
  const t = useT();
  const { busy, error, run } = useAction();
  const [text, setText] = useState("");
  const names = { customer: t("العميل", "Customer"), ai: t("المساعد", "Assistant"), owner: t("أنت", "You") };
  async function act(name: string, body?: unknown) {
    if (await run(name, () => api(`${path}/${chat.id}/${name}`, "POST", body))) {
      setText("");
      onChange();
    }
  }
  return (
    <Card className="space-y-4">
      <ul className="space-y-3">
        {chat.messages.map((message) => (
          <li key={message.id} className={`w-fit max-w-[85%] rounded-xl px-4 py-2 ${message.role === "customer" ? "bg-page" : "ms-auto bg-nova-wash"}`}>
            <span className="text-sm text-soft">{names[message.role]}</span>
            <p dir="auto" className="whitespace-pre-wrap"><LinkedText text={message.text} /></p>
          </li>
        ))}
      </ul>
      <ErrorNote error={error} />
      <form className="space-y-3 border-t border-line pt-4" onSubmit={(event) => { event.preventDefault(); act("reply", { text }); }}>
        <TextArea aria-label={t("ردك", "Your reply")} value={text} maxLength={1500} onChange={(event) => setText(event.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" busy={busy === "reply"} disabled={!text.trim() || busy !== ""}>{t("رد", "Reply")}</Button>
          {chat.waiting_for_owner && (
            <Button look="plain" busy={busy === "resolve"} disabled={busy !== ""} onClick={() => act("resolve")}>{t("خلصت، المساعد يكمل", "Done, let the assistant continue")}</Button>
          )}
        </div>
      </form>
    </Card>
  );
}
