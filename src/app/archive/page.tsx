import Link from "next/link";
import type { QueryFilter } from "mongoose";
import Post, { type PostDoc } from "@/models/Post";
import PostList from "@/components/PostList";
import { ready } from "@/lib/ready";
import { formatDate } from "@/lib/format";
import { toCardData } from "@/lib/postCards";

export default async function ArchivePage() {
  await ready();

  const query: QueryFilter<PostDoc> = { status: "resolved" };
  const posts = await Post.find(query)
    .sort({ resolvedAt: -1 })
    .limit(50)
    .populate("poster", "name role department")
    .lean()
    .exec();

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <h1 className="text-2xl font-semibold">Archive</h1>
      <p className="mt-1 max-w-prose text-sm text-neutral-600">
        Items that were returned or handed in. Kept for reference, out of the
        active feed.
      </p>

      <div className="mt-6">
        <PostList
          posts={posts.map(toCardData)}
          emptyMessage="Nothing has been resolved yet."
        />
      </div>

      {posts.length > 0 ? (
        <p className="mt-6 text-xs text-neutral-500">
          Showing the {posts.length} most recently resolved. Oldest of these on{" "}
          {formatDate(posts[posts.length - 1].resolvedAt ?? posts[posts.length - 1].createdAt)}.
        </p>
      ) : null}

      <p className="mt-6">
        <Link href="/posts" className="text-sm underline">
          Back to the feed
        </Link>
      </p>
    </main>
  );
}