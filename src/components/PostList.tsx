import PostCard, { type PostCardData } from "./PostCard";

export default function PostList({
  posts,
  emptyMessage,
}: {
  posts: PostCardData[];
  emptyMessage: string;
}) {
  if (posts.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-600">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
    </div>
  );
}
