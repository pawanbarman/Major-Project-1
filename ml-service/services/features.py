"""Heuristic attribute extraction + pairwise feature build for /score.

Stand-in for a trained extractor: reads color/brand/model/condition/size/
unique-feature mentions out of a post's title+description, and derives the
category/location/time/title/description similarities from raw fields. The
result is a mapping of the 11 metadata feature names (metadata.json order is
enforced by matcher.metadata_probability, never here).

"Not mentioned" is represented as None and maps to a neutral 0.5 similarity,
so the trained model sees weak evidence rather than a full miss when an
attribute is absent from both descriptions. Swap this module's internals for a
real extractor later without touching /score.
"""

from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Mapping

COLORS = [
    "black", "white", "red", "blue", "dark blue", "navy", "green", "yellow",
    "orange", "purple", "pink", "brown", "gray", "grey", "silver", "gold",
    "teal", "beige", "maroon", "olive", "cyan", "magenta", "tan",
]

BRANDS = [
    "apple", "samsung", "sony", "bose", "jbl", "nike", "adidas", "puma",
    "dell", "hp", "lenovo", "asus", "acer", "oneplus", "xiaomi", "realme",
    "oppo", "vivo", "motorola", "google", "microsoft", "anker", "skullcandy",
    "boat", "canon", "nikon", "casio", "fossil", "ray-ban", "gucci", "levi's",
]

CONDITIONS = [
    "brand new", "like new", "good condition", "fair condition", "slightly used",
    "used", "mint", "refurbished", "scratched", "damaged", "broken", "cracked",
    "dirty", "water damaged", "worn", "sealed", "new",
]

_UNIQUE_WORDS = [
    "engraved", "monogram", "embroidered", "embroidered", "personalized",
    "personalised", "custom", "handmade", "hand made", "etched", "sticker",
    "stickers", "decal", "decals", "initials", "logo", "autograph",
    "autographed", "stitched", "limited edition",
]

_SIZE_UNIT_RE = re.compile(
    r"\b\d+(?:\.\d+)?\s*(?:inches?|inch|gb|tb|mb|kg|g|ml|cl|l)\b"
)
_SIZE_WORD_RE = re.compile(r"\b(?:small|medium|large|x-small|x-small|x-large|xxl|xl|xs|small)\b")

# A model token must look like one: letters AND digits, e.g. "s24", "xps13",
# "iphone15". Plain words ("black", "found", "lost") are not models, so
# nothing is extracted from an ordinary title and the pair falls back to the
# neutral 0.5 rather than a spurious 0.0.
_MODEL_RE = re.compile(r"\b(?=[a-z0-9]*[a-z])(?=[a-z0-9]*\d)[a-z0-9]{2,}\b")

_TOKENS_RE = re.compile(r"[a-z0-9]+")

# Words that appear in nearly every lost/found title but carry no identity.
# Comparing titles without them lets "Lost black earbuds" and "Found black
# earbuds" read as the near-identical descriptions they are.
_TITLE_STOP = {
    "lost", "found", "missing", "my", "our", "your", "his", "her", "their",
    "the", "a", "an", "of", "in", "on", "at", "and", "or", "with", "for",
    "to", "is", "was", "it", "this", "that", "some", "near", "by",
}


def _find_words(text: str, values: list[str]) -> str | None:
    """First word-boundary match of any value in the (lowercased) text."""
    pattern = re.compile(
        r"\b(?:" + "|".join(map(re.escape, values)) + r")\b"
    )
    match = pattern.search(text)
    return match.group(0) if match else None


def _model(text: str) -> str | None:
    # only a token that combines letters and digits ("s24", "xps13") is taken
    # as a model number. Ordinary words are skipped, so a pair without a real
    # model mention stays neutral instead of mismatching on the first word.
    for match in _MODEL_RE.finditer(text):
        candidate = match.group(0)
        if len(candidate) >= 3:
            return candidate
    return None


def _size(text: str) -> str | None:
    unit = _SIZE_UNIT_RE.search(text)
    if unit:
        return unit.group(0)
    word = _SIZE_WORD_RE.search(text)
    return word.group(0) if word else None


def extract_attributes(title: str, description: str) -> dict[str, str | None]:
    """Attribute name -> extracted lowercase value, or None when unmentioned."""
    text = f"{title} {description}".lower()
    return {
        "color": _find_words(text, COLORS),
        "brand": _find_words(text, BRANDS),
        "model": _model(text),
        "unique_feature": _find_words(text, _UNIQUE_WORDS),
        "condition": _find_words(text, CONDITIONS),
        "size": _size(text),
    }


# ---------------------------------------------------------------------------
# similarity helpers
# ---------------------------------------------------------------------------
def _tokens(text: str) -> set[str]:
    return set(_TOKENS_RE.findall((text or "").lower()))


def _jaccard(a: str, b: str) -> float:
    left, right = _tokens(a), _tokens(b)
    if not left or not right:
        return 0.0
    return len(left & right) / len(left | right)


def _overlap(a: str, b: str, skip: set[str] | None = None) -> float:
    """Overlap coefficient: |A ∩ B| / min(|A|, |B|).

    Suited to the short fields where one side is a cleaner restatement of the
    other ("Golden ear buds" vs "Firebolt ear buds", "train upper seat" vs
    "in a train seat"): the shared core counts fully instead of being diluted
    by words only one side has. Jaccard would score both of those at 0.5 and
    0.4; overlap scores them at 0.67. `skip` drops filler before comparing.
    """
    left, right = _tokens(a), _tokens(b)
    if skip:
        left, right = left - skip, right - skip
    if not left or not right:
        return 0.0
    return len(left & right) / min(len(left), len(right))


def _attr_sim(a: str | None, b: str | None) -> float:
    """Both mentioned -> equality/containment, else neutral 0.5."""
    if not a or not b:
        return 0.5
    return 1.0 if a == b or a in b or b in a else 0.0


def _enum_sim(a: str | None, b: str | None) -> float:
    if not a and not b:
        return 0.5
    return 1.0 if (a or "").strip().lower() == (b or "").strip().lower() else 0.0


def _location_sim(a: str | None, b: str | None) -> float:
    """Token overlap for locations; 0.5 when either side is absent.

    Locations are free text once a poster picks "Other", so plain equality
    would call "train upper seat" and "in a train seat" unrelated places.
    """
    if not a or not b:
        return 0.5
    return _overlap(a, b)


def _time_sim(a: str | None, b: str | None) -> float:
    """Closeness of lost/found dates: 0.5 when unknown, else a two-week decay.

    1/(1 + days/14): same day 1.0, a day 0.93, a week 0.67, a fortnight 0.5.
    A lost/found pair rarely falls on one day, so the curve is deliberately
    gentle rather than punishing anything past the same date.
    """
    if not a or not b:
        return 0.5
    try:
        day_a = datetime.fromisoformat(a).date()
        day_b = datetime.fromisoformat(b).date()
    except ValueError:
        return 0.5
    return 1.0 / (1.0 + abs((day_b - day_a).days) / 14.0)


# ---------------------------------------------------------------------------
# public entry point
# ---------------------------------------------------------------------------
def build_pair_features(
    query: Mapping[str, Any], candidate: Mapping[str, Any]
) -> dict[str, float]:
    """The 11 metadata_features for one query/candidate pair, keyed by name.

    Items are dicts with keys: title, description, category, location, date
    (ISO). category/location should already be the effective label (the app
    resolves custom "other" values before sending).
    """
    q_attrs = extract_attributes(query.get("title", ""), query.get("description", ""))
    c_attrs = extract_attributes(
        candidate.get("title", ""), candidate.get("description", "")
    )
    attribute_names = (
        "color", "brand", "model", "unique_feature", "condition", "size"
    )

    features = {
        "category_similarity": _enum_sim(query.get("category"), candidate.get("category")),
        "title_similarity": _overlap(
            query.get("title"), candidate.get("title"), _TITLE_STOP
        ),
        "description_similarity": _jaccard(
            query.get("description"), candidate.get("description")
        ),
        "location_similarity": _location_sim(
            query.get("location"), candidate.get("location")
        ),
        "time_similarity": _time_sim(query.get("date"), candidate.get("date")),
    }
    for name in attribute_names:
        features[f"{name}_similarity"] = _attr_sim(q_attrs[name], c_attrs[name])
    return features