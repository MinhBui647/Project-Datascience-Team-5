"""Opt-in checks against a provisioned, read-only EPL_DATA_ROOT snapshot."""
from __future__ import annotations

import json
import os
import unittest

from fastapi.testclient import TestClient

from dashboard.backend.app.core.store import get_store
from dashboard.backend.app.main import create_app


@unittest.skipUnless(os.getenv("EPL_INTEGRATION_TESTS") == "1", "Set EPL_INTEGRATION_TESTS=1 with a provisioned EPL_DATA_ROOT")
class RuntimeEndpointsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.store = get_store()
        # Avoid lifespan/background sync: tests only read the supplied snapshot.
        cls.app = create_app()
        cls.client = TestClient(cls.app)

    @classmethod
    def tearDownClass(cls):
        cls.client.close()

    def assertStrictJson(self, response):
        self.assertEqual(response.status_code, 200, response.text[:200])
        return json.loads(response.text, parse_constant=lambda value: self.fail(value))

    def test_all_get_endpoints_and_post_predict(self):
        values = {"home_team": "Arsenal", "away_team": "Chelsea", "home": "Arsenal", "away": "Chelsea", "team": "Arsenal"}
        checked = 0
        for path, spec in self.app.openapi()["paths"].items():
            if "get" not in spec:
                continue
            params = {param["name"]: values[param["name"]] for param in spec["get"].get("parameters", []) if param["name"] in values}
            with self.subTest(endpoint=path):
                self.assertStrictJson(self.client.get(path, params=params))
            checked += 1
        self.assertGreaterEqual(checked, 29)
        self.assertStrictJson(self.client.post("/api/v1/predict", json={"home_team": "Arsenal", "away_team": "Chelsea"}))

    def test_replay_uses_selected_match_and_prior_snapshot(self):
        row = self.store.predictions_test.iloc[0]
        data = self.assertStrictJson(self.client.get("/api/v1/predict", params={
            "home_team": row.home_team, "away_team": row.away_team, "season": row.season, "match_id": row.match_id,
        }))
        self.assertEqual(data["prediction_mode"], "pre_match_replay")
        self.assertEqual(data["actual_match"]["match_id"], row.match_id)
        self.assertTrue(all(match["date"] < data["snapshot_date"] for match in data["h2h"]["recent_matches"]))

    def test_network_reference_ci_is_not_translated_from_another_baseline(self):
        data = self.assertStrictJson(self.client.get("/api/v1/network/graph"))
        graph_rows = [row for row in data["link_evaluation"] if row["kind"] == "graph"]
        self.assertTrue(graph_rows)
        for row in graph_rows:
            self.assertIsNotNone(row["lo"])
            self.assertIsNotNone(row["hi"])
            self.assertNotIn("85", row["label"])
        for row in data["link_evaluation"]:
            if row["kind"] != "graph" and row["base_log_loss"] is not None:
                self.assertIsNone(row["lo"])
                self.assertIsNone(row["hi"])


if __name__ == "__main__":
    unittest.main()
