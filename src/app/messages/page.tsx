import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import mongoose, { type QueryFilter } from "mongoose";
import Conversation, { countUnread, type ConversationDoc } from "@/models/Conversation";
import { ready } from "@/lib/ready";
import { currentUser } from "@/lib/session";
import { formatWhen, initials } from "@/lib/format";
import { toChatMessages } from "@/lib/chat";
import ChatThread from "@/components/ChatThread";
import UnreadSync from "@/components/UnreadSync";
import { sendMessage } from "@/lib/actions/conversations";
import {
  primaryButtonClass,
  ghostButtonClass,
  inputClass,
} from "@/components/FormParts";

const THREAD_ERRORS: Record<string, string> = {
  empty: "Write something before sending.",
};

type Participant = { _id: unknown; name?: string };
type PopulatedPost = { _id: unknown; title?: string; type?: string; status?: string; location?: unknown };
type SidebarConversation = {
  _id: unknown;
  participants?: Participant[];
  post?: PopulatedPost;
  messages?: { _id: unknown; sender: unknown; body: string; createdAt: Date }[];
  reads?: Record<string, unknown>;
  lastMessageAt?: Date;
};

function first(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0] || undefined;
  return value || undefined;
}

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ready();
  // A suspended account is signed out, not crashed: currentUser hides it, and
  // the inbox redirects instead of reaching an assertion that would 500.
  const user = await currentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const c = first(params.c);
  if (c && !mongoose.isValidObjectId(c)) notFound();

  const query: QueryFilter<ConversationDoc> = { participants: user._id };

  // Stamped before the reads, not after: a message that arrives while the
  // query runs is not in the result, so it must not be marked read with a
  // later timestamp and silently cleared.
  const openedAt = new Date();

  const [conversations, selected] = (await Promise.all([
    Conversation.find(query)
      .sort({ lastMessageAt: -1 })
      .limit(50)
      .populate("participants", "name role")
      .populate("post", "title type status")
      .lean()
      .exec(),
    c
      ? Conversation.findOne({ _id: c, participants: user._id })
          .populate("participants", "name")
          .populate("post", "title type status location")
          .lean()
          .exec()
      : Promise.resolve(null),
  ])) as [SidebarConversation[], SidebarConversation | null];

  // Not "forbidden": the URL must not confirm the thread exists.
  if (c && !selected) notFound();

  // Opening a thread clears its unread count everywhere.
  if (c && selected) await Conversation.markConversationRead(c, String(user._id), openedAt);

  const selectedId = c && selected ? c : null;
  const error = THREAD_ERRORS[String(params.error ?? "")];

  const other = selected?.participants?.find(
    (participant) =>
      String(participant._id) !== String(user._id),
  );
  const post = selected?.post ?? null;
  const postId = post ? String(post._id) : null;

  return (
    <main className="h-[calc(100dvh-3.5rem)] overflow-hidden">
      <div className="grid h-full md:grid-cols-[320px_1fr]">
        <aside
          className={`${selectedId ? "hidden md:flex" : "flex"} h-full min-h-0 flex-col border-r border-neutral-200 bg-surface`}
        >
          <div className="border-b border-neutral-200 px-4 py-3">
            <h1 className="text-lg font-semibold">Messages</h1>
            <p className="text-xs text-neutral-500">
              Chats about lost and found items
            </p>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {conversations.length === 0 ? (
              <p className="m-4 rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-600">
                No conversations yet. Open a post and message the poster.
              </p>
            ) : (
              <ul>
                {conversations.map((item) => {
                  const id = String(item._id);
                  const person = item.participants?.find(
                    (participant) =>
                      String(participant._id) !== String(user._id),
                  );
                  const last = item.messages?.[item.messages.length - 1];
                  const active = id === selectedId;
                  const unread = countUnread(
                    item.messages,
                    item.reads,
                    String(user._id),
                  );

                  return (
                    <li key={id}>
                      <Link
                        href={`/messages?c=${id}`}
                        aria-current={active ? "page" : undefined}
                        className={`flex gap-3 border-b border-neutral-100 px-4 py-3 ${
                          active
                            ? "bg-brand-soft"
                            : "bg-surface hover:bg-neutral-50"
                        }`}
                      >
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                            active
                              ? "bg-brand text-brand-ink"
                              : "bg-neutral-100 text-neutral-600"
                          }`}
                        >
                          {initials(person?.name ?? "?")}
                        </span>
                        <span className="min-w-0 flex-1">
<span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium">
                            {person?.name ?? "Unknown"}
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {!active && unread > 0 ? (
                              <span
                                aria-label={`${unread} unread messages`}
                                className="inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-semibold leading-5 text-white"
                              >
                                {unread > 99 ? "99+" : unread}
                              </span>
                            ) : null}
                            <span className="shrink-0 text-xs text-neutral-500">
                              {formatWhen(item.lastMessageAt ?? new Date())}
                            </span>
                          </span>
                        </span>
                          <span className="mt-0.5 block truncate text-xs text-neutral-500">
                            {item.post?.title ?? "Post withdrawn"}
                          </span>
                          <span className="mt-0.5 block truncate text-sm text-neutral-600">
                            {last?.body ?? "No messages yet"}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        <section
          className={`${selectedId ? "flex" : "hidden md:flex"} h-full min-h-0 flex-col bg-black/40`}
        >
          {selectedId && selected ? (
            <>
              <UnreadSync key={selectedId} />
              <header className="flex items-center gap-3 border-b border-neutral-200 bg-surface px-4 py-3">
                <Link
                  href="/messages"
                  className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-neutral-100 md:hidden"
                  aria-label="Back to conversations"
                >
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M12 4l-6 6 6 6" />
                  </svg>
                </Link>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
                  {initials(other?.name ?? "?")}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold">
                    {other?.name ?? "Conversation"}
                  </h2>
                  <p className="truncate text-xs">
                    {postId && post ? (
                      <Link
                        href={`/posts/${postId}`}
                        className="text-brand hover:underline"
                      >
                        {post.title}
                      </Link>
                    ) : (
                      <span className="text-neutral-500">
                        The post behind this thread no longer exists.
                      </span>
                    )}
                  </p>
                </div>
                {postId && post ? (
                  <Link
                    href={`/posts/${postId}`}
                    className={`${ghostButtonClass} hidden shrink-0 sm:inline-flex`}
                  >
                    View post
                  </Link>
                ) : null}
              </header>

              {post?.status === "deleted" ? (
                <p className="border-b border-neutral-200 bg-neutral-100 px-4 py-2 text-xs text-neutral-600">
                  That post was withdrawn. The conversation stays readable so
                  you can still arrange the handover.
                </p>
              ) : null}

              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                <ChatThread
                  // Remount on a thread switch, and again when a server render
                  // brings a new message (a send), so the fresh initialMessages
                  // replace the state instead of going stale until the poll.
                  key={`${selectedId}:${selected.messages?.length ?? 0}`}
                  endpoint={`/api/conversations/${selectedId}/messages`}
                  initialMessages={toChatMessages(
                    selected.messages,
                    String(user._id),
                  )}
                />
              </div>

              {error ? (
                <p
                  role="alert"
                  className="border-t border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800"
                >
                  {error}
                </p>
              ) : null}

              <form
                action={sendMessage}
                className="flex items-end gap-2 border-t border-neutral-200 bg-surface px-4 py-3"
              >
                <input type="hidden" name="conversationId" value={selectedId} />
                <label className="sr-only" htmlFor="body">
                  Message
                </label>
                <textarea
                  id="body"
                  name="body"
                  rows={2}
                  required
                  maxLength={2000}
                  placeholder="Write a message"
                  className={`${inputClass} max-h-32 flex-1 resize-none`}
                />
                <button type="submit" className={`${primaryButtonClass} shrink-0`}>
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-neutral-500">
              {conversations.length === 0
                ? "No conversations yet. Open a post and message the poster."
                : "Select a conversation to start chatting."}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
