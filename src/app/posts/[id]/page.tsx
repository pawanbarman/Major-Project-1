import Link from "next/link";
import { notFound } from "next/navigation";
import mongoose from "mongoose";
import Post from "@/models/Post";
import { categoryLabel, locationLabel } from "@/constants";
import { formatDate, initials } from "@/lib/format";
import { currentUser } from "@/lib/session";
import { ready } from "@/lib/ready";
import { toMatchCandidate } from "@/lib/postCards";
import { MATCHING_ENABLED, MATCH_PCT_THRESHOLD, scoreFeed } from "@/lib/match";
import PostOwnerActions from "@/components/PostOwnerActions";
import { startConversation } from "@/lib/actions/conversations";
import {
  cardClass,
  badgeClass,
  lostBadgeClass,
  foundBadgeClass,
  primaryButtonClass,
  ghostButtonClass,
} from "@/components/FormParts";

const ACTION_ERRORS: Record<string, string> = {
  forbidden: "Only the person who posted this can change it.",
  "not-open": "That post is no longer open, so it cannot be changed.",
  "not-found": "That post no longer exists.",
  "own-post": "This is your own post, so there is nobody to message about it.",
};

export default async function PostDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ready();

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();

  const [post, user, sp] = await Promise.all([
    Post.findById(id)
      .populate("poster", "name role department")
      .lean()
      .exec(),
    currentUser(),
    searchParams,
  ]);

  if (!post) notFound();

  const query = String(sp.error ?? "");
  const justResolved = String(sp.resolved ?? "") === "1";

  if (post.status === "deleted") {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
        <h1 className="text-xl font-semibold">This post has been deleted</h1>
        <p className="mt-2 text-sm text-neutral-600">
          The person who posted it withdrew it. Existing conversations about it
          still work.
        </p>
        <Link href="/posts" className="mt-4 inline-block text-sm underline">
          Back to the feed
        </Link>
      </main>
    );
  }

  const lost = post.type === "lost";
  const category = categoryLabel(post.category, post.customCategory);
  const location = locationLabel(post.location, post.customLocation);
  const isOwner = user ? String(post.poster?._id ?? "") === String(user._id) : false;
  const resolved = post.status === "resolved";

  // "Potential match": score this post against the viewer's own open posts, so
  // the other side of the story is flagged while they read it. Signed-out
  // viewers and owners pay nothing, and any ML failure degrades to no badge.
  const referencePosts =
    MATCHING_ENABLED && user && !isOwner && post.status === "open"
      ? await Post.find({ poster: user._id, status: "open" })
          .select(
            "_id type title description category customCategory location customLocation dateLostOrFound embedding",
          )
          .lean()
          .exec()
      : [];

  const scores = referencePosts.length
    ? await scoreFeed(referencePosts.map(toMatchCandidate), [
        toMatchCandidate(post),
      ])
    : new Map<string, number>();

  const rawPct = scores?.get(String(post._id));
  const matchPct =
    rawPct !== undefined && Math.round(rawPct * 100) >= MATCH_PCT_THRESHOLD
      ? Math.round(rawPct * 100)
      : null;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <Link href="/posts" className="text-sm text-neutral-600 underline underline-offset-2 hover:text-neutral-900">
        Back to the feed
      </Link>

      {ACTION_ERRORS[query] ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {ACTION_ERRORS[query]}
        </p>
      ) : null}

      {justResolved ? (
        <p
          role="status"
          className="mt-4 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          Marked as resolved. It is now in the{" "}
          <Link href="/archive" className="underline underline-offset-2">
            archive
          </Link>
          .
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className={lost ? lostBadgeClass : foundBadgeClass}>
          {lost ? "Lost" : "Found"}
        </span>
        {resolved ? (
          <span className={`${badgeClass} bg-neutral-100 text-neutral-600`}>
            Resolved
          </span>
        ) : null}
      </div>

      <h1 className="mt-2 text-2xl font-semibold">{post.title}</h1>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          {post.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- served from our own uploads dir, no optimizer needed
            <img
              src={post.photoUrl}
              alt={post.title}
              className="max-h-[32rem] w-full rounded-xl border border-neutral-200 bg-neutral-50 object-contain"
            />
          ) : null}

          <p className="mt-5 whitespace-pre-wrap text-sm leading-relaxed text-neutral-800">
            {post.description}
          </p>

          <div className={`${cardClass} mt-6 p-4`}>
            <h2 className="text-sm font-semibold">Details</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-neutral-500">Category</dt>
                <dd>{category}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-neutral-500">Location</dt>
                <dd>{location}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-neutral-500">
                  {lost ? "Last seen" : "Found on"}
                </dt>
                <dd>{formatDate(post.dateLostOrFound)}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-neutral-500">Posted</dt>
                <dd>{formatDate(post.createdAt)}</dd>
              </div>
            </dl>
          </div>
        </div>

        <aside className="self-start lg:sticky lg:top-20">
          <div className={`${cardClass} p-4`}>
            {post.poster ? (
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
                  {initials(post.poster.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {post.poster.name}
                  </p>
                  <p className="truncate text-xs text-neutral-500">
                    {post.poster.department ?? ""}
                    {post.poster.department ? " · " : ""}
                    {post.poster.role === "staff" ? "Staff" : ""}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-neutral-500">Poster unavailable</p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={`${badgeClass} ${resolved ? "bg-neutral-100 text-neutral-600" : "bg-brand-soft text-brand"}`}
              >
                {resolved ? "Resolved" : "Open"}
              </span>
              {matchPct != null ? (
                <span
                  className={`${badgeClass} bg-amber-100 text-amber-800`}
                  title="This looks like it may match a post you made."
                >
                  Potential match · {matchPct}%
                </span>
              ) : null}
              <span className="text-xs text-neutral-500">
                Posted {formatDate(post.createdAt)}
              </span>
            </div>

            <div className="mt-4 border-t border-neutral-200 pt-4">
              {!user ? (
                <Link href="/login" className={`${ghostButtonClass} w-full`}>
                  Sign in to message the poster
                </Link>
              ) : post.status === "open" && isOwner ? (
                <PostOwnerActions postId={id} />
              ) : !isOwner ? (
                <form action={startConversation}>
                  <input type="hidden" name="postId" value={id} />
                  <button type="submit" className={`${primaryButtonClass} w-full`}>
                    Chat with poster
                  </button>
                </form>
              ) : null}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
