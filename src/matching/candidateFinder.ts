import Post from "../models/Post";

export interface SourceReport {
  type: string;
  poster?: unknown;
}

function posterId(poster: unknown): unknown {
  if (poster && typeof poster === "object" && "_id" in poster) {
    return (poster as { _id: unknown })._id;
  }
  return poster;
}

export function buildCandidateQuery(
  source: SourceReport,
): Record<string, unknown> {
  const opposite = source.type === "lost" ? "found" : "lost";
  const query: Record<string, unknown> = { type: opposite, status: "open" };
  const exclude = posterId(source.poster);
  if (exclude != null) query.poster = { $ne: exclude };
  return query;
}

export async function findEligibleCandidates(source: SourceReport) {
  return Post.find(buildCandidateQuery(source))
    .populate("poster", "name role department")
    .lean()
    .exec();
}
