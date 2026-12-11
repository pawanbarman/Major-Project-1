"use client";

// The navbar renders the badge twice (desktop links and the mobile menu), so
// every instance shares one poller and one count instead of double-polling the
// API. Opening a thread pings requestUnreadRefresh so the badge clears at once
// instead of waiting for the next tick.

export const UNREAD_REFRESH_EVENT = "unread:refresh";

type Listener = (count: number, increased: boolean) => void;

const POLL_MS = 5000;

const listeners = new Set<Listener>();
let count = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;

function publish(next: number) {
  if (next === count) return;
  const increased = next > count;
  count = next;
  for (const listener of listeners) listener(count, increased);
}

async function poll() {
  if (document.visibilityState === "visible") {
    try {
      const response = await fetch("/api/unread", { cache: "no-store" });
      if (response.ok) publish((await response.json()).count);
    } catch {
      // A dropped poll is not worth surfacing; the next one retries.
    }
  }
  timer = setTimeout(poll, POLL_MS);
}

function refresh() {
  clearTimeout(timer);
  void poll();
}

function start() {
  if (running) return;
  running = true;
  window.addEventListener(UNREAD_REFRESH_EVENT, refresh);
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  void poll();
}

function stop() {
  running = false;
  clearTimeout(timer);
  window.removeEventListener(UNREAD_REFRESH_EVENT, refresh);
  window.removeEventListener("focus", refresh);
  document.removeEventListener("visibilitychange", refresh);
}

export function subscribeUnread(
  listener: Listener,
  initial: number,
): () => void {
  if (!running) count = initial;
  listeners.add(listener);
  start();
  listener(count, false);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}

export function requestUnreadRefresh() {
  if (running) refresh();
}
