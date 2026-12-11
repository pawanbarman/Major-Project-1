import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { currentUser } from "@/lib/session";
import { db } from "@/lib/db";
import Post from "@/models/Post";
import { toCardData } from "@/lib/postCards";
import { findEligibleCandidates } from "@/matching/candidateFinder";
import { imageSimilarityProvider } from "@/matching/imageProvider";
import { ownerId, rankMatches } from "@/matching/ranking";

const LIMIT = 10;

// Owner-or-admin preview of a report's ranked matches. Read-only: it scores on
// demand and persists nothing, so a GET has no side effects.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  await db();
  const report = await Post.findById(id)
    .populate("poster", "name role department")
    .lean()
    .exec();

  // An outsider gets the same 404 as a missing report, so the URL leaks nothing.
  if (!report) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const isOwner = ownerId(report.poster) === String(user._id);
  if (!isOwner && user.role !== "admin") {
    return NextResponse.json({ error: "Not permitted." }, { status: 403 });
  }

  const candidates = await findEligibleCandidates(report);
  const ranked = await rankMatches(report, candidates, {
    limit: LIMIT,
    imageSimilarity: imageSimilarityProvider,
  });

  return NextResponse.json({
    reportId: String(report._id),
    type: report.type,
    matches: ranked.map((match) => {
      const score = Math.round(match.score * 100);
      return {
        lostReportId: match.lostReportId,
        foundReportId: match.foundReportId,
        lostReportOwnerId: match.lostReportOwnerId,
        score,
        confidence: match.confidence,
        evidence: match.evidence,
        summary: match.summary,
        imageSimilarity: match.imageSimilarity,
        report: toCardData(match.report, score),
      };
    }),
  });
}
