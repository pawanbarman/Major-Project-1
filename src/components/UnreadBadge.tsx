"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { subscribeUnread } from "@/lib/unread";

export default function UnreadBadge({ initialCount }: { initialCount: number }) {
  const [count, setCount] = useState(initialCount);
  const [bump, setBump] = useState(0);
  const pathname = usePathname();

  useEffect(
    () =>
      subscribeUnread((next, increased) => {
        setCount(next);
        if (increased) setBump((value) => value + 1);
      }, initialCount),
    [initialCount],
  );

  // Keep the count visible in the tab title without dropping the page's own
  // title: strip a previous prefix, then re-add it.
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = count > 0 ? `(${count}) ${base}` : base;
  }, [count, pathname]);

  if (count <= 0) return null;

  return (
    <span
      key={bump}
      aria-label={`${count} unread messages`}
      className={`${
        bump > 0 ? "unread-bump " : ""
      }ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-semibold leading-5 text-white`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
