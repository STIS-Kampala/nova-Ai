"use client";

import { AssistantChat } from "@/components/assistant-chat";
import { TodayPanel } from "@/components/today-panel";

export default function StoreHomePage() {
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
      <AssistantChat />
      <TodayPanel />
    </div>
  );
}
