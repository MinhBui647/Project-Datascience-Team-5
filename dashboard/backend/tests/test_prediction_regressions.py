"""Regression fixtures for prediction identity, source fallback and historical panels."""
from __future__ import annotations

import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import numpy as np
import pandas as pd

from dashboard.backend.app.core.store import get_club_meta, resolve_team_name
from dashboard.backend.app.schemas.models import PredictRequest
from dashboard.backend.app.services import live_sync_service, predictor_service, tactical_service, system_service, readiness_service
from dashboard.backend.app.services import tv6_prematch_service as tv6
from dashboard.backend.app.services.league_service import get_club_detail, get_eda_summary


def fixture_store():
    matches = pd.DataFrame([dict(match_id="m1", date="2026-08-01", season="2026/27",
        home_team="Arsenal", away_team="Chelsea", home_club_id="ARS", away_club_id="CHE",
        home_goals=0, away_goals=0, result="D")])
    features = matches.assign(home_elo=1600.0, away_elo=1550.0)
    return SimpleNamespace(version="test", matches=matches, master_features=features,
        upcoming_features=features.iloc[:0], upcoming_matches=matches.iloc[:0],
        seasons=["2026/27"], latest_season="2026/27", all_teams=["Arsenal", "Chelsea"],
        latest_teams={"Arsenal", "Chelsea"}, model_bundle=dict(poi_feats=["elo_diff"], rho=0.0,
        poisson_models=object(), final_spec={"kind": "blend", "w": 0.7, "a": {"feats": ["elo_diff"]}}, final_model=object()))


class PredictionRegressionTests(unittest.TestCase):
    def test_exact_casefold_aliases(self):
        self.assertEqual(get_club_meta(" tot ")["club_id"], "TOT")
        self.assertEqual(resolve_team_name("ars", ["Arsenal"]), "Arsenal")
        self.assertNotEqual(get_club_meta("Arsene")["club_id"], "ARS")
        df = pd.DataFrame(dict(team=["Arsenal", "Tottenham"], club_id=["ARS", "TOT"]))
        self.assertEqual(system_service._match_team_mask(df, "team", "club_id", "tot").tolist(), [False, True])
        self.assertFalse(system_service._match_team_mask(df, "team", "club_id", "Arsene").any())

    def test_elo_carry_applies_to_every_season(self):
        row = pd.Series(dict(home_team="Arsenal", home_elo=1800, away_elo=1500, season="2020/21"))
        self.assertAlmostEqual(predictor_service._post_match_elo(row, "Arsenal", "2026/27"), 1500 + 0.8 ** 6 * 300)

    def test_saved_blend_weight_and_observed_zero(self):
        with patch.object(predictor_service, "predict_lams", return_value=(np.array([1.2]), np.array([0.9]))), \
             patch.object(predictor_service, "proba_HDA", return_value=np.array([[0.8, 0.1, 0.1]])):
            result = predictor_service.predict_matchup(fixture_store(), PredictRequest(home_team="ars", away_team="che"))
        self.assertIn("0.70 LR", result.models[2].label)
        self.assertAlmostEqual(result.primary_probs.p_home, 0.7 * 0.8 + 0.3 * result.models[1].p_home, delta=0.0001)
        self.assertEqual(next(f for f in result.feature_comparison if f.key == "goals_for5").home_value, 0)

    def test_html_response_uses_csv_fallback(self):
        maps = dict(fd_to_cid={"Arsenal": "ARS", "Chelsea": "CHE"}, std_to_cid={}, cid_to_std={"ARS": "Arsenal", "CHE": "Chelsea"})
        csv = b"Date,HomeTeam,AwayTeam,FTHG,FTAG\n01/08/2026,Arsenal,Chelsea,2,1\n"
        with patch.object(live_sync_service, "_http_get_bytes", side_effect=[b"<html>" + b"blocked" * 30, csv]):
            rows, source = live_sync_service._fetch_fd_matches(maps)
        self.assertEqual(source, "huggingface-2627")
        self.assertEqual(next(iter(rows.values()))["home_goals"], 2)

    def test_missing_optional_features_and_empty_eda(self):
        store = fixture_store()
        self.assertIsNone(get_club_detail(store, "ars").match_log[0].xg5)
        store.matches = store.matches.iloc[:0]
        json.dumps(get_eda_summary(store).model_dump(), allow_nan=False)

    def test_tactical_missing_corners_are_not_zero_observations(self):
        cache = tactical_service._build_cache(fixture_store())
        row = cache.by_match_side[("m1", 1)]
        self.assertEqual(row["finishing_conv_pct_post"], 25.0)
        expected = round(((0.5 * 0.42 + 0.5 * 7.5 / 12 - 0.42) / 0.26) * 100, 1)
        self.assertEqual(row["chance_quality_score_100_post"], expected)

    def test_lineup_fallback_preserves_home_away(self):
        mid = "EPL_2026_2027_TOT_FUL"
        lineup = pd.DataFrame([dict(team="Tottenham", opp="Fulham", club_id="TOT", match_id=mid),
                               dict(team="Fulham", opp="Tottenham", club_id="FUL", match_id=mid)])
        with patch.object(Path, "exists", return_value=True), \
             patch.object(system_service, "_cached_by_signature", return_value=(lineup, pd.DataFrame(), pd.DataFrame(), None, None)):
            correct = system_service.get_system_match_prep(home="tot", away="ful")
            reversed_pair = system_service.get_system_match_prep(home="ful", away="tot")
        self.assertEqual(correct.home.team, "Tottenham")
        self.assertIsNone(reversed_pair.home)
        self.assertIsNone(reversed_pair.away)

    def test_overdue_fixture_resolves_with_strict_historical_cutoff(self):
        played = pd.DataFrame([dict(match_id="played", date="2026-09-10", dt=pd.Timestamp("2026-09-10"), season="2026/27", home_team="Arsenal", away_team="Chelsea")])
        upcoming = pd.DataFrame([dict(match_id="overdue", date="2026-09-01", season="2026/27", home_team="Arsenal", away_team="Chelsea")])
        data = SimpleNamespace(played=played, upcoming=upcoming, predictions=pd.DataFrame(),
            long=pd.DataFrame(dict(date=pd.to_datetime(["2026-08-30", "2026-09-05"]))))
        ctx = tv6._resolve(data, "overdue", None, None)
        self.assertEqual(ctx.mode, "upcoming")
        self.assertEqual(len(tv6._before(data, ctx)), 1)

    def test_chance_cohort_excludes_hypothetical_relegated_club(self):
        rows = [dict(team=team, season="2026/27", xg_any_for=float(i + 1), xg_any_against=1.0)
                for i, team in enumerate(["Arsenal", "Chelsea", "Liverpool", "Tottenham"]) for _ in range(3)]
        rows += [dict(team="Luton", season="2023/24", xg_any_for=1000., xg_any_against=1000.) for _ in range(3)]
        ctx = tv6._Ctx("pair", "Luton", "Arsenal", pd.Timestamp("2026-10-01"), None, "2026/27", None, None, None)
        data = SimpleNamespace(source="clean", source_file="fixture", upcoming=pd.DataFrame())
        panel = tv6._chances_panel(data, ctx, pd.DataFrame(rows))
        self.assertEqual(panel.n_teams, 4)
        self.assertEqual(panel.metrics[0].league_avg, 2.5)
        self.assertIsNone(panel.metrics[0].home_for)

    def test_readiness_registry_without_psi_column(self):
        with TemporaryDirectory() as temp:
            base = Path(temp)
            (base / "readiness_report.json").write_text('{"modules": {}}', encoding="utf-8")
            pd.DataFrame(dict(feature=["elo_diff"], status=["READY"])).to_csv(base / "feature_registry.csv", index=False)
            with patch.object(readiness_service, "READINESS_DIR", base):
                result = readiness_service.get_readiness_evidence()
            self.assertEqual(result.psi_drift, [])
            json.dumps(result.model_dump(), allow_nan=False)


if __name__ == "__main__":
    unittest.main()
