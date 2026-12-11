"""Metadata-model parity, ensemble/decision, and bad input (Phase 16).

Locks the behaviour the app relies on: that score_from_embeddings reproduces
the trained pipeline, applies the 90/10 ensemble, and maps scores onto the
metadata.json decision thresholds. No image model is loaded here, so this
module needs no Hugging Face download.

Run from ml-service/:  python -m unittest discover
"""

from __future__ import annotations

import json
import math
import unittest
from pathlib import Path
from unittest import mock

import joblib
import numpy as np

from services import matcher

MODEL_DIR = Path(matcher.MODEL_DIR)


def _load_meta() -> dict:
    with (MODEL_DIR / "metadata.json").open(encoding="utf-8") as fh:
        return json.load(fh)


class MetadataParityTest(unittest.TestCase):
    """sigmoid(intercept + Σ coef·z) must equal the pipeline's own probability."""

    def setUp(self) -> None:
        self.names = matcher.required_features()
        self.pipeline = joblib.load(MODEL_DIR / "metadata_matcher.joblib")
        self.scaler = self.pipeline.named_steps["scaler"]
        self.classifier = self.pipeline.named_steps["classifier"]

    def _manual(self, values: list[float]) -> float:
        x = np.asarray(values, dtype=float)
        z = (x - self.scaler.mean_) / self.scaler.scale_
        logit = float(self.classifier.intercept_[0]) + float(
            np.dot(self.classifier.coef_[0], z)
        )
        return 1.0 / (1.0 + math.exp(-logit))

    def test_manual_sigmoid_matches_the_pipeline(self) -> None:
        for values in ([0.5] * 11, [1.0] * 11, [float(i) for i in range(11)]):
            features = dict(zip(self.names, values))
            self.assertAlmostEqual(
                matcher.metadata_probability(features), self._manual(values), places=10
            )

    def test_golden_value_is_frozen(self) -> None:
        # Frozen for the all-0.5 vector; a retrain that changes the artifact
        # should change this deliberately, not silently.
        features = dict(zip(self.names, [0.5] * 11))
        self.assertAlmostEqual(
            matcher.metadata_probability(features),
            0.0014881936356365888,
            places=12,
        )

    def test_feature_order_comes_from_metadata_json(self) -> None:
        self.assertEqual(self.names, _load_meta()["metadata_features"])


class EnsembleTest(unittest.TestCase):
    def setUp(self) -> None:
        matcher._load()

    def test_ninety_ten_ensemble_and_decision(self) -> None:
        # 0.9 * 0.62 + 0.1 * 0.81 = 0.639, below the 0.70 high-confidence bar.
        with mock.patch.object(matcher, "metadata_probability", return_value=0.62):
            a = np.array([1.0, 0.0], dtype=np.float32)
            b = np.array([0.81, math.sqrt(1 - 0.81**2)], dtype=np.float32)
            result = matcher.score_from_embeddings({}, a, b)
        self.assertAlmostEqual(result["metadata_probability"], 0.62, places=10)
        self.assertAlmostEqual(result["image_similarity"], 0.81, places=6)
        self.assertAlmostEqual(result["final_score"], 0.639, places=6)
        self.assertEqual(result["decision"], "POSSIBLE_MATCH")

    def test_missing_image_falls_back_to_metadata(self) -> None:
        with mock.patch.object(matcher, "metadata_probability", return_value=0.62):
            result = matcher.score_from_embeddings({})
        self.assertIsNone(result["image_similarity"])
        self.assertEqual(result["final_score"], 0.62)


class DecisionThresholdTest(unittest.TestCase):
    def setUp(self) -> None:
        matcher._load()

    def test_boundaries_are_inclusive(self) -> None:
        self.assertEqual(matcher._decide(0.70), "HIGH_CONFIDENCE")
        self.assertEqual(matcher._decide(0.40), "POSSIBLE_MATCH")

    def test_just_below_a_boundary_steps_down(self) -> None:
        self.assertEqual(matcher._decide(0.699999), "POSSIBLE_MATCH")
        self.assertEqual(matcher._decide(0.399999), "LOW_CONFIDENCE")

    def test_extremes(self) -> None:
        self.assertEqual(matcher._decide(1.0), "HIGH_CONFIDENCE")
        self.assertEqual(matcher._decide(0.0), "LOW_CONFIDENCE")


class BadInputTest(unittest.TestCase):
    def setUp(self) -> None:
        self.names = matcher.required_features()

    def test_missing_feature_names_the_gap(self) -> None:
        features = {
            name: 0.5 for name in self.names if name != "title_similarity"
        }
        with self.assertRaises(ValueError) as ctx:
            matcher.metadata_probability(features)
        self.assertIn("title_similarity", str(ctx.exception))

    def test_all_missing_features_are_listed(self) -> None:
        with self.assertRaises(ValueError) as ctx:
            matcher.metadata_probability({})
        message = str(ctx.exception)
        for name in self.names:
            self.assertIn(name, message)

    def test_non_numeric_feature_is_rejected(self) -> None:
        features = {name: 0.5 for name in self.names}
        features["title_similarity"] = "not-a-number"
        with self.assertRaises(ValueError):
            matcher.metadata_probability(features)


if __name__ == "__main__":
    unittest.main()
