import Link from "next/link";
import { categoryLabel, locationLabel } from "@/constants";
import { formatDate } from "@/lib/format";
import { lostBadgeClass, foundBadgeClass } from "@/components/FormParts";

export type PostCardData = {
  id: string;
  type: string;
  title: string;
  description: string;
  category: string;
  customCategory?: string | null;
  location: string;
  customLocation?: string | null;
  dateLostOrFound: Date;
  createdAt: Date;
  photoUrl?: string | null;
  poster: { name: string; role: string; department?: string } | null;
  // Percentage (0-100) at or above the match threshold; null = not a match
  // or matching was unavailable (degraded mode renders no badge).
  matchPct?: number | null;
};

export default function PostCard({ post }: { post: PostCardData }) {
  const lost = post.type === "lost";
  const category = categoryLabel(post.category, post.customCategory);
  const location = locationLabel(post.location, post.customLocation);

  return (
    <article className="glass-card card-creative flex h-80 flex-col overflow-hidden">
      <Link href={`/posts/${post.id}`} className="flex h-full flex-col">
        <div className="relative min-h-0 flex-1 bg-neutral-100">
          {post.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- served from our own uploads dir, no optimizer needed
            <img
              src={post.photoUrl}
              alt={post.title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-sm text-neutral-400">
              {category}
            </span>
          )}
          <span
            className={`absolute left-2 top-2 ${lost ? lostBadgeClass : foundBadgeClass}`}
          >
            {lost ? "Lost" : "Found"}
          </span>
          {post.matchPct != null ? (
            <span className="absolute right-2 top-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
              Potential match · {post.matchPct}%
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-col p-3 sm:p-4">
          <h2 className="line-clamp-2 text-base font-medium">{post.title}</h2>
          <p className="mt-1 line-clamp-2 text-sm text-neutral-600">
            {post.description}
          </p>

          <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs text-neutral-500">
            <span className="truncate">
              {location} · {category}
            </span>
            <span className="shrink-0 font-mono">{formatDate(post.createdAt)}</span>
          </div>
          <p className="mt-1 truncate text-xs text-neutral-500">
            {post.poster
              ? `Posted by ${post.poster.name}${
                  post.poster.department ? `, ${post.poster.department}` : ""
                }${post.poster.role === "staff" ? " (staff)" : ""}`
              : "Poster unavailable"}
          </p>
        </div>
      </Link>
    </article>
  );
}
