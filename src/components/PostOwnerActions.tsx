"use client";

import { deletePost, resolvePost } from "@/lib/actions/posts";

export default function PostOwnerActions({ postId }: { postId: string }) {
  return (
    <div className="flex flex-col gap-2">
      <form action={resolvePost}>
        <input type="hidden" name="postId" value={postId} />
        <button
          type="submit"
          className="w-full rounded-lg border border-neutral-300 bg-surface px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
        >
          Mark as resolved
        </button>
      </form>

      <form action={deletePost}>
        <input type="hidden" name="postId" value={postId} />
        <button
          type="submit"
          className="w-full rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
          onClick={(event) => {
            if (!confirm("Delete this post? It disappears from the feed, but any conversation about it stays open.")) {
              event.preventDefault();
            }
          }}
        >
          Delete post
        </button>
      </form>

      <p className="text-xs text-neutral-600">
        Resolving keeps the post in the archive. Deleting hides it completely.
      </p>
    </div>
  );
}
