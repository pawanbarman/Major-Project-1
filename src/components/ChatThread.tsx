"use client";

import { useEffect, useRef, useState } from "react";
import { formatWhen } from "@/lib/format";

const POLL_MS = 4000;

export type ChatMessage = {
  id: string;
  body: string;
  createdAt: string;
  mine: boolean;
};

export default function ChatThread({
  endpoint,
  initialMessages,
}: {
  endpoint: string;
  initialMessages: ChatMessage[];
}) {
  const [messages, setMessages] = useState(initialMessages);
  const bottom = useRef<HTMLDivElement>(null);

  // Only a change in count scrolls, so the four-second poll does not yank a
  // reader who has scrolled up; a new message or a freshly opened thread does.
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      if (stopped) return;

      // No requests at all while the tab is hidden, rather than a poll that
      // throws the answer away.
      if (document.visibilityState === "visible") {
        try {
          const response = await fetch(endpoint, { cache: "no-store" });
          // The thread may have switched while this was in flight; a resolved
          // answer for the old endpoint must not overwrite the new thread.
          if (stopped) return;
          if (response.ok) setMessages((await response.json()).messages);
        } catch {
          // A dropped poll is not worth surfacing; the next one retries.
        }
      }

      if (!stopped) timer = setTimeout(poll, POLL_MS);
    }

    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [endpoint]);

  if (messages.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-600">
        No messages yet. Say hello and arrange a handover.
      </p>
    );
  }

  return (
    <div className="flex w-full flex-col">
      {messages.map((message, index) => {
        const prev = index > 0 ? messages[index - 1] : null;
        const next = messages[index + 1] ?? null;
        const tightTop = prev !== null && prev.mine === message.mine;
        const tightBottom = next !== null && next.mine === message.mine;

        return (
          <div
            key={message.id}
            className={`max-w-[75%] rounded-xl px-3 py-2 text-sm ${
              index === 0 ? "" : tightTop ? "mt-1" : "mt-3"
            } ${
              message.mine
                ? `self-end bg-brand text-brand-ink${tightBottom ? "" : " rounded-br-sm"}`
                : `self-start border border-neutral-200 bg-surface text-neutral-800${tightBottom ? "" : " rounded-bl-sm"}`
            }`}
          >
            <p className="whitespace-pre-wrap break-words">{message.body}</p>
            {!tightBottom ? (
              <p
                className={`mt-1 text-[11px] ${
                  message.mine ? "text-right text-brand-ink/70" : "text-neutral-400"
                }`}
              >
                {formatWhen(message.createdAt)}
              </p>
            ) : null}
          </div>
        );
      })}
      <div ref={bottom} />
    </div>
  );
}
