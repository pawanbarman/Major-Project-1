"use client";

import { useEffect } from "react";
import { requestUnreadRefresh } from "@/lib/unread";

// Opening (or switching to) a thread marks it read on the server; this tells
// the shared poller to refetch now so the navbar badge clears immediately.
export default function UnreadSync() {
  useEffect(() => {
    requestUnreadRefresh();
  }, []);
  return null;
}
