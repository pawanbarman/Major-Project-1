"""Phase 1 self-test: /embed path without the HTTP layer.

Embeds a known tiny image twice and asserts a stable, 768-d, L2-normalized
vector (the invariants /score relies on). Requires the model deps from
requirements.txt; downloads DINOv2 on first run.

Run from ml-service/:  python self_test.py
"""

from __future__ import annotations

import sys
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))

from services import features, matcher  # noqa: E402


def test_embed() -> None:
    buf = BytesIO()
    Image.new("RGB", (32, 32), (120, 30, 200)).save(buf, format="PNG")
    data = buf.getvalue()

    first = matcher.embed_image(data)
    second = matcher.embed_image(data)

    assert first.shape == (768,), f"expected 768-d, got {first.shape}"
    assert np.allclose(first, second), "embedding is not deterministic"
    norm = float(np.linalg.norm(first))
    assert abs(norm - 1.0) < 1e-3, f"not L2-normalized: {norm}"
    print(f"OK embed dim={first.shape[0]} norm={norm:.4f} deterministic")


def test_features_and_score() -> None:
    same_a = {
        "title": "Black wireless earbuds",
        "description": "Black earbuds in a Sony case, medium size, good condition",
        "category": "electronics",
        "location": "Main Library",
        "date": "2026-10-01",
    }
    same_b = {
        "title": "Black wireless earbuds",
        "description": "Black earbuds in a Sony case, medium size, good condition",
        "category": "electronics",
        "location": "Main Library",
        "date": "2026-10-01",
    }
    different = {
        "title": "Red notebook",
        "description": "Red ruled A4 notebook with graph paper",
        "category": "notebooks",
        "location": "Cafeteria",
        "date": "2026-01-05",
    }

    same_sim = features.build_pair_features(same_a, same_b)
    diff_sim = features.build_pair_features(same_a, different)

    assert same_sim["category_similarity"] == 1.0
    assert diff_sim["category_similarity"] == 0.0
    assert same_sim["color_similarity"] == 1.0
    assert diff_sim["title_similarity"] < same_sim["title_similarity"]

    score_same = matcher.score_from_embeddings(same_sim)
    score_diff = matcher.score_from_embeddings(diff_sim)
    assert score_same["image_similarity"] is None, "no embeddings -> metadata only"
    assert score_same["final_score"] > score_diff["final_score"], (
        "identical items must score above unrelated items"
    )
    print(
        f"OK features+score same={score_same['final_score']:.3f} "
        f"diff={score_diff['final_score']:.3f}"
    )


def main() -> None:
    test_embed()
    test_features_and_score()


if __name__ == "__main__":
    main()