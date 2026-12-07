"""Regression checks for refresh authorization, concurrent caches and invalid artifacts."""
from __future__ import annotations

import json
import os
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from dashboard.backend.app.core.store import get_store
from dashboard.backend.app.main import create_app
from dashboard.backend.app.services import deep_evaluation_service as deep
from dashboard.backend.app.services.evaluation_service import get_evaluation_summary, get_predictions
from dashboard.backend.app.services.network_service import get_network_graph


class ApiRegressionTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.app.dependency_overrides[get_store] = lambda: SimpleNamespace()
        # No lifespan: these checks must not start live sync or read fitted models.
        self.client = TestClient(self.app)

    def tearDown(self):
        self.client.close()

    def test_refresh_key_required_for_every_flag_combination(self):
        with patch.dict(os.environ, {"REFRESH_API_KEY": "regression-test-token"}), patch(
            "dashboard.backend.app.api.routes.reload_store"
        ) as reload_store:
            for sync_hf in ("true", "false"):
                for live in ("true", "false"):
                    for headers in ({}, {"X-Refresh-Token": "wrong"}):
                        response = self.client.post(
                            f"/api/v1/data/refresh?sync_hf={sync_hf}&live={live}", headers=headers,
                        )
                        self.assertEqual(response.status_code, 403)
            reload_store.assert_not_called()

    def test_authorized_local_refresh_still_works(self):
        store = SimpleNamespace(
            matches=pd.DataFrame({"date": ["2026-01-01"]}), latest_season="2025/26",
            latest_season_matches=1, n_test_matches=0, data_mtime="", loaded_at="", version="v1",
        )
        with patch.dict(os.environ, {"REFRESH_API_KEY": "regression-test-token"}), patch(
            "dashboard.backend.app.api.routes.reload_store", return_value=store,
        ):
            response = self.client.post(
                "/api/v1/data/refresh?sync_hf=false&live=false",
                headers={"X-Refresh-Token": "regression-test-token"},
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "reloaded")

    def test_oversized_queries_and_comparison_list_are_rejected(self):
        cases = [
            ("/api/v1/predict", {"home_team": "x" * 101, "away_team": "Arsenal"}),
            ("/api/v1/tactical/matchup", {"home_team": "Arsenal", "away_team": "x" * 101}),
            ("/api/v1/eda/explorer", {"team": "x" * 101}),
            ("/api/v1/eda/features", {"snapshot_date": "x" * 11}),
            ("/api/v1/clubs/compare", {"teams": "A,B,C,D,E"}),
            ("/api/v1/evaluation/predictions", {"team": "x" * 101}),
        ]
        for url, params in cases:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url, params=params).status_code, 422)
        self.assertEqual(self.client.post("/api/v1/predict", json={
            "home_team": "x" * 101, "away_team": "Arsenal",
        }).status_code, 422)


class EvaluationRegressionTests(unittest.TestCase):
    def test_cache_read_is_locked_and_version_matches_response(self):
        old = SimpleNamespace(version="v1")
        new = SimpleNamespace(version="v2")
        with patch.object(deep, "_CACHED_VERSION", "v1"), patch.object(deep, "_CACHED_RESPONSE", old), patch.object(
            deep, "_compute_deep_evaluation", side_effect=lambda store: store,
        ):
            started = threading.Event()
            done = threading.Event()

            def read():
                started.set()
                result = deep.get_deep_evaluation(old)
                done.set()
                return result

            with ThreadPoolExecutor(max_workers=1) as executor:
                with deep._CACHE_LOCK:
                    future = executor.submit(read)
                    self.assertTrue(started.wait(2))
                    self.assertFalse(done.wait(0.05), "Cache reader bypassed the publication lock")
                self.assertIs(future.result(timeout=2), old)
            self.assertIs(deep.get_deep_evaluation(new), new)
            self.assertEqual(deep._CACHED_VERSION, "v2")
            self.assertIs(deep._CACHED_RESPONSE, new)

    def test_paired_bootstrap_p_value_uses_both_tails(self):
        rng = SimpleNamespace(integers=lambda *args, **kwargs: np.array([[0, 0], [0, 1], [1, 1], [1, 1]]))
        base, new = np.array([2.0, 0.0]), np.array([0.0, 1.0])
        delta, low, high, p_value = deep._paired_bootstrap(base, new, rng, b_iter=4)
        self.assertEqual(delta, -0.5)
        self.assertLess(low, 0)
        self.assertGreater(high, 0)
        self.assertEqual(p_value, 1.0)
        self.assertEqual(deep._paired_bootstrap(new, base, rng, b_iter=4)[3], p_value)

    def test_incomplete_evaluation_artifacts_return_serializable_empty_results(self):
        store = SimpleNamespace(
            predictions_test=pd.DataFrame({"p_home": [np.inf]}), test_metrics=pd.DataFrame({"model": ["M3"]}),
            hypothesis_tests=pd.DataFrame({"H": ["H1"]}), link_eval_summary=pd.DataFrame({"config": ["85"]}),
            run_info={}, model_bundle={},
        )
        summary = get_evaluation_summary(store)
        self.assertEqual(summary.n_test, 0)
        self.assertEqual(summary.test_metrics, [])
        json.dumps(summary.model_dump(), allow_nan=False)
        self.assertEqual(get_predictions(store).total, 0)

    def test_deep_evaluation_excludes_nonfinite_probabilities(self):
        store = SimpleNamespace(predictions_test=pd.DataFrame([dict(
            match_id="bad", season="2025/26", date="2026-01-01", home_team="Arsenal", away_team="Chelsea",
            p_home=np.inf, p_draw=0.2, p_away=0.3, pred_result="H", true_result="A",
        )]))
        self.assertTrue(deep._prepare_eval_df(store)[0].empty)

    def test_network_omits_optional_artifacts_with_missing_columns(self):
        incomplete = pd.DataFrame({"unrelated": [1]})
        store = SimpleNamespace(
            node_metrics_alltime=incomplete, edges_alltime=incomplete, node_metrics_by_season=incomplete,
            notable_pairs=incomplete, link_eval_summary=incomplete, network_summary={},
        )
        data = get_network_graph(store)
        self.assertEqual(data.nodes, [])
        self.assertEqual(data.edges, [])
        json.dumps(data.model_dump(), allow_nan=False)



if __name__ == "__main__":
    unittest.main()
