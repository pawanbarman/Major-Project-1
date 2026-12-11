import Link from "next/link";
import { logout } from "@/lib/actions/auth";
import { currentUser } from "@/lib/session";
import Conversation from "@/models/Conversation";
import { initials } from "@/lib/format";
import UnreadBadge from "./UnreadBadge";

const navLinkClass = "rounded-full px-3 py-1.5 text-sm hover:bg-neutral-100";

const menuLinkClass = "block px-4 py-2 text-sm hover:bg-neutral-100";

const summaryClass =
  "flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-full hover:bg-neutral-100 [&::-webkit-details-marker]:hidden";

const brand = (
  <Link href="/" className="flex items-center gap-2 pr-1 font-semibold">
    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-xs font-bold text-brand-ink">
      SLF
    </span>
    <span className="text-sm sm:text-base">
      <span className="hidden sm:inline">Smart </span>Lost &amp; Found
    </span>
  </Link>
);

export default async function Nav() {
  const user = await currentUser();

  // Guests get the brand and nothing else; every control is for signed-in users.
  if (!user) {
    return (
      <header className="sticky top-4 z-40 flex justify-center px-4">
        <nav className="flex w-fit items-center gap-1.5 rounded-full glass py-1.5 pl-3 pr-2 shadow-lg">
          {brand}
        </nav>
      </header>
    );
  }

  // Server-rendered first paint; UnreadBadge then polls to stay fresh.
  const unread = await Conversation.totalUnread(String(user._id));

  const accountMenu = (
    <>
      <p className="border-b border-neutral-100 px-4 py-2 text-sm font-medium">
        {user.name}
      </p>
      <Link href="/posts?mine=1" className={menuLinkClass}>
        My posts
      </Link>
      <Link href="/archive" className={menuLinkClass}>
        Archive
      </Link>
      {user.role === "admin" ? (
        <Link href="/admin" className={menuLinkClass}>
          Admin
        </Link>
      ) : null}
      <form action={logout} className="border-t border-neutral-100">
        <button
          type="submit"
          className={`${menuLinkClass} w-full text-left text-red-600`}
        >
          Sign out
        </button>
      </form>
    </>
  );

  return (
    <header className="sticky top-4 z-40 flex justify-center px-4">
      <nav className="flex w-fit items-center gap-1.5 rounded-full glass py-1.5 pl-3 pr-2 shadow-lg">
        {brand}

        <div className="ml-1 hidden items-center md:flex">
          <Link href="/" className={navLinkClass}>
            Home
          </Link>
          <Link href="/posts" className={navLinkClass}>
            Posts
          </Link>
          <Link href="/messages" className={navLinkClass}>
            Messages
            <UnreadBadge initialCount={unread} />
          </Link>
        </div>

        <div className="ml-1 flex items-center gap-1.5">
          <details className="relative hidden md:block">
            <summary
              className={`${summaryClass} bg-brand-soft font-semibold text-brand hover:bg-brand-soft`}
            >
              {initials(user.name)}
              <span className="sr-only">Account menu</span>
            </summary>
            <div className="glass absolute right-0 mt-2 w-52 overflow-hidden rounded-2xl py-1 shadow-xl">
              {accountMenu}
            </div>
          </details>

          <details className="relative md:hidden">
            <summary className={summaryClass} aria-label="Menu">
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M3 5h14M3 10h14M3 15h14" />
              </svg>
            </summary>
            <div className="glass absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl py-1 shadow-xl">
              <Link href="/" className={menuLinkClass}>
                Home
              </Link>
              <Link href="/posts" className={menuLinkClass}>
                Posts
              </Link>
              <Link href="/messages" className={menuLinkClass}>
                Messages
                <UnreadBadge initialCount={unread} />
              </Link>
              <Link href="/posts/new" className={menuLinkClass}>
                Post an item
              </Link>
              {accountMenu}
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
}
