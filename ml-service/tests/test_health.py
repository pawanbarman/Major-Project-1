"""/health must answer without loading any model (Phase 16).

The service is expected to boot and report healthy even when the metadata
artifact or the DINOv2 weights are unavailable, so /health is the readiness
probe and must never depend on either model. Patching matcher._load with a
failing side effect proves health never calls it.

Run from ml-service/:  python -m unittest discover
"""

from __future__ import annotations

import unittest
from unittest import mock

import app
from services import matcher


class HealthTest(unittest.TestCase):
    def test_health_loads_no_model(self) -> None:
        boom = AssertionError("health must not load the metadata or image model")
        with mock.patch.object(matcher, "_load", side_effect=boom):
            self.assertEqual(
                app.health(), {"status": "ok", "service": "leftbehind-ml"}
            )


if __name__ == "__main__":
    unittest.main()
