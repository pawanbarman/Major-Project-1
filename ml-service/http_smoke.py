import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

svc = Path(__file__).resolve().parent
sys.path.insert(0, str(svc))

from services import features  # noqa: E402

proc = subprocess.Popen(
    [sys.executable, "-m", "uvicorn", "app:app", "--host", "127.0.0.1", "--port", "8765", "--log-level", "warning"],
    cwd=svc,
)
try:
    base = "http://127.0.0.1:8765"
    deadline = time.time() + 60
    while True:
        try:
            urllib.request.urlopen(base + "/health", timeout=2)
            break
        except Exception:
            if time.time() > deadline:
                raise
            time.sleep(1)

    def post(path, body):
        req = urllib.request.Request(
            base + path,
            data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)

    emb = [0.1] * 768
    n = sum(x * x for x in emb) ** 0.5
    emb = [x / n for x in emb]
    payload = {
        "query": {
            "id": "q", "title": "Black earbuds", "description": "Black Sony earbuds medium",
            "category": "electronics", "location": "Main Library", "date": "2026-10-01", "embedding": emb,
        },
        "candidates": [
            {
                "id": "c1", "title": "Black earbuds", "description": "Black Sony earbuds medium",
                "category": "electronics", "location": "Main Library", "date": "2026-10-01", "embedding": emb,
            },
            {
                "id": "c2", "title": "Red notebook", "description": "Red A4 notebook",
                "category": "notebooks", "location": "Cafeteria", "date": "2026-01-05", "embedding": None,
            },
        ],
    }
    res = post("/score", payload)
    print("score ok:", json.dumps(res, indent=2))
    by_id = {r["id"]: r for r in res["results"]}
    r1, r2 = by_id["c1"], by_id["c2"]
    assert r1["decision"] == "HIGH_CONFIDENCE" and r1["final_score"] > 0.9
    assert r2["image_similarity"] is None and r2["final_score"] < r1["final_score"]
    print("score assertions passed")

    # /predict happy path: the 11 metadata features built from a real pair.
    feats = features.build_pair_features(
        payload["query"],
        payload["candidates"][0],
    )
    pres = post("/predict", {"metadata_features": feats})
    print("predict ok:", json.dumps(pres, indent=2))
    assert isinstance(pres["final_score"], float)
    assert pres["final_score"] > 0.5 and pres["decision"] == "HIGH_CONFIDENCE"
    print("predict assertions passed")
finally:
    proc.terminate()
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill()