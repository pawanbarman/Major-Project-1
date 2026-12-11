import Link from "next/link";
import type { QueryFilter } from "mongoose";
import { CATEGORIES, LOCATIONS, type Category, type Location } from "@/constants";
import { ready } from "@/lib/ready";
import { toCardData, toMatchCandidate } from "@/lib/postCards";
import { MATCHING_ENABLED, MATCH_PCT_THRESHOLD, scoreFeed } from "@/lib/match";
import Post, { type PostDoc } from "@/models/Post";
import PostList from "@/components/PostList";
import PostFilters, {
  hrefFor,
  type FeedFilters,
} from "@/components/PostFilters";
import { currentUser } from "@/lib/session";
import { primaryButtonClass, ghostButtonClass } from "@/components/FormParts";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGE_SIZE = 30;

function first(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0] || undefined;
  return value || undefined;
}

function narrow<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
): T | undefined {
  return value && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

export default async function PostsPage({ searchParams }: { searchParams: SearchParams }) {
  await ready();

  const params = await searchParams;
  const feedError = first(params.error);
  const filters: FeedFilters = {
    type: first(params.type),
    category: first(params.category),
    location: first(params.location),
    q: first(params.q),
    mine: first(params.mine),
    page: first(params.page),
  };

  const user = await currentUser();

  // User-defined categories ("Other" posts) are offered as filter options so
  // they can be narrowed to exactly. distinct() returns the raw values; sort
  // then filter to strings for a stable dropdown.
  const customCategories = (
    (await Post.distinct("customCategory", {
      customCategory: { $ne: null },
    }).exec()) as unknown[]
  ).filter((value): value is string => typeof value === "string").sort();

  const customLocations = (
    (await Post.distinct("customLocation", {
      customLocation: { $ne: null },
    }).exec()) as unknown[]
  ).filter((value): value is string => typeof value === "string").sort();

  const rawPage = Number.parseInt(filters.page ?? "1", 10);
  const page = Number.isFinite(rawPage) && rawPage > 1 ? Math.min(rawPage, 50) : 1;

  // "My posts" drops the open-only filter so an owner can also reach the posts
  // they have already resolved or deleted.
  const mine = filters.mine === "1" && Boolean(user);
  const query: QueryFilter<PostDoc> = mine
    ? { poster: user!._id }
    : { status: "open" };

  if (filters.type === "lost" || filters.type === "found") {
    query.type = filters.type;
  }
  const category = narrow<Category>(filters.category, CATEGORIES);
  if (category) {
    query.category = category;
  } else if (filters.category && customCategories.includes(filters.category)) {
    query.category = "other";
    query.customCategory = filters.category;
  }
  const location = narrow<Location>(filters.location, LOCATIONS);
  if (location) {
    query.location = location;
  } else if (filters.location && customLocations.includes(filters.location)) {
    query.location = "Other";
    query.customLocation = filters.location;
  }
  if (filters.q) query.$text = { $search: filters.q };

  // "Load more" re-renders from the top with a higher cap: previous items stay
  // in place and a new post arriving between clicks cannot shift the window.
  const cap = PAGE_SIZE * page;
  const fetched = await Post.find(query)
    .sort({ createdAt: -1 })
    .limit(cap + 1)
    .populate("poster", "name role department")
    .lean()
    .exec();

  const hasMore = fetched.length > cap;
  const posts = hasMore ? fetched.slice(0, cap) : fetched;

  // "Match to your item": score the visible feed against the viewer's own open
  // posts (lost pairs with found and vice versa), so a scan finds the other
  // side of the story. Degrades silently — any failure or a signed-out viewer
  // renders the feed exactly as before, without badges.
  const referencePosts =
    MATCHING_ENABLED && user && !mine
      ? await Post.find({ poster: user!._id, status: "open" })
          .select(
            "_id type title description category customCategory location customLocation dateLostOrFound embedding",
          )
          .lean()
          .exec()
      : [];

  const scores = referencePosts.length
    ? await scoreFeed(
        referencePosts.map(toMatchCandidate),
        posts.map(toMatchCandidate),
      )
    : new Map<string, number>();

  const scored = posts.map((post) => {
    const pct = scores?.get(String(post._id));
    const matchPct =
      pct !== undefined && Math.round(pct * 100) >= MATCH_PCT_THRESHOLD
        ? Math.round(pct * 100)
        : null;
    return { post, matchPct };
  });

  // Dynamic feed: a post that may match one of the viewer's own items floats to
  // the top, highest percentage first. Array.sort is stable, so non-matches
  // (null -> -1) and equal scores keep their newest-first order, and a viewer
  // with no matches sees the feed exactly as before.
  scored.sort((a, b) => (b.matchPct ?? -1) - (a.matchPct ?? -1));

  const cards = scored.map(({ post, matchPct }) => toCardData(post, matchPct));

  const filtered = Boolean(
    filters.type || filters.category || filters.location || filters.q,
  );

  return (
    <main id="feed" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold text-shiny">
          {mine ? "My posts" : "Lost & found"}
        </h1>
        {user ? (
          <Link href="/posts/new" className={primaryButtonClass}>
            + Post
          </Link>
        ) : (
          <Link href="/login" className="text-sm underline underline-offset-2">
            Sign in to post
          </Link>
        )}
      </div>

      <div className="mt-6">
        <PostFilters
          filters={filters}
          mine={mine}
          customCategories={customCategories}
          customLocations={customLocations}
        />
      </div>

      {feedError === "not-found" ? (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          That post no longer exists, so there was nothing to change.
        </p>
      ) : null}

      <div className="mt-6">
        <PostList
          posts={cards}
          emptyMessage={
            mine
              ? "You have not posted anything yet."
              : filtered
                ? "Nothing matches those filters."
                : "No open items yet. Be the first to post."
          }
        />
      </div>

      {hasMore ? (
        <div className="mt-8 flex justify-center">
          <Link
            href={hrefFor(filters, { page: String(page + 1) })}
            className={ghostButtonClass}
          >
            Load more
          </Link>
        </div>
      ) : null}
    </main>
  );
}
