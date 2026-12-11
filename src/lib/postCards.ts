import type { PostCardData } from "@/components/PostCard";
import { categoryLabel, locationLabel } from "@/constants";
import type { MatchCandidate } from "@/lib/match";

type LeanPost = {
  _id: unknown;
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
  embedding?: number[] | null;
  poster: { name: string; role: string; department?: string } | null;
};

// The feed and the archive both need this, and the list only takes a handful
// of fields, so the mapping lives in one place.
export function toCardData(
  post: LeanPost,
  matchPct?: number | null,
): PostCardData {
  return {
    id: String(post._id),
    type: post.type,
    title: post.title,
    description: post.description,
    category: post.category,
    customCategory: post.customCategory ?? null,
    location: post.location,
    customLocation: post.customLocation ?? null,
    dateLostOrFound: post.dateLostOrFound,
    createdAt: post.createdAt,
    photoUrl: post.photoUrl ?? null,
    poster: post.poster,
    matchPct: matchPct ?? null,
  };
}

// The ML service scores raw fields, not card fields: effective labels and an
// ISO date, plus the stored embedding when present.
export function toMatchCandidate(post: LeanPost): MatchCandidate {
  return {
    id: String(post._id),
    type: post.type,
    title: post.title,
    description: post.description,
    category: categoryLabel(post.category, post.customCategory),
    location: locationLabel(post.location, post.customLocation),
    date: post.dateLostOrFound ? post.dateLostOrFound.toISOString() : null,
    embedding: Array.isArray(post.embedding) ? post.embedding : null,
  };
}