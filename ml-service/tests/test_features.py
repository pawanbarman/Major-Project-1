"""Regression pin for the Phase 12 extractor fix (Phase 16).

The prototype extractor used to score every realistic pair near zero: it
counted "lost"/"found"/"my" filler in titles, took the first long word as a
"model", and required the same day to give any time credit. These titles,
locations, and dates are the real seed pair. If the fix is reverted, the pair
drops back under the 40% bar and this module goes red.

Run from ml-service/:  python -m unittest discover
"""

from __future__ import annotations

import unittest

from services import features, matcher

LOST_EARBUDS = {
    "title": "Firebolt ear buds",
    "description": "",
    "category": "electronics",
    "location": "in a train seat",
    "date": "2026-10-01",
}
FOUND_EARBUDS = {
    "title": "Golden ear buds",
    "description": "",
    "category": "electronics",
    "location": "train upper seat",
    "date": "2026-10-02",
}
UNRELATED = {
    "title": "Red ruled notebook",
    "description": "",
    "category": "notebooks",
    "location": "Cafeteria",
    "date": "2026-01-05",
}

THRESHOLD = 0.40


class ExtractorRegressionTest(unittest.TestCase):
    def test_earbud_pair_clears_the_threshold(self) -> None:
        built = features.build_pair_features(LOST_EARBUDS, FOUND_EARBUDS)
        score = matcher.score_from_embeddings(built)["final_score"]
        self.assertGreaterEqual(score, THRESHOLD)

    def test_unrelated_pair_stays_under_the_threshold(self) -> None:
        built = features.build_pair_features(LOST_EARBUDS, UNRELATED)
        score = matcher.score_from_embeddings(built)["final_score"]
        self.assertLess(score, THRESHOLD)

    def test_title_overlap_ignores_lost_found_filler(self) -> None:
        sim = features._overlap(
            "Lost black earbuds", "Found black earbuds", features._TITLE_STOP
        )
        self.assertEqual(sim, 1.0)

    def test_location_overlap_survives_a_restatement(self) -> None:
        # "in a train seat" vs "train upper seat": the old equality/0.0 path
        # called these unrelated places.
        self.assertAlmostEqual(
            features._location_sim("in a train seat", "train upper seat"), 2 / 3
        )

    def test_model_token_needs_letters_and_digits(self) -> None:
        self.assertIsNone(features._model("black found lost"))
        self.assertEqual(features._model("galaxy s24 ultra"), "s24")

    def test_time_similarity_uses_a_two_week_decay(self) -> None:
        self.assertAlmostEqual(features._time_sim("2026-10-01", "2026-10-01"), 1.0)
        self.assertAlmostEqual(features._time_sim("2026-10-01", "2026-10-15"), 0.5)
        self.assertEqual(features._time_sim(None, "2026-10-01"), 0.5)


if __name__ == "__main__":
    unittest.main()
