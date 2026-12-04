"""features.py: Elo is regressed to the mean once per new season, also when the season has no played match yet
(pre-season predictions, hypothetical fixtures of Training_ML_Hethong/pairs.py).
Run from the project root:  python -m pytest "Data integration and preprocessing/tests" -q
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import features as F  # noqa: E402


def season_rows(played_second_season: bool) -> pd.DataFrame:
    rows = [("S1_1", "2025/26", "2025-08-16", "AAA", "BBB", "played", 3, 0),
            ("S1_2", "2025/26", "2025-12-20", "BBB", "AAA", "played", 0, 2),
            ("S2_1", "2026/27", "2026-08-15", "AAA", "BBB", "played" if played_second_season else "upcoming", 1, 1),
            ("S2_2", "2026/27", "2026-08-22", "BBB", "AAA", "upcoming", None, None)]
    m = pd.DataFrame(rows, columns=["match_id", "season", "date", "home_club_id", "away_club_id", "status",
                                    "home_goals", "away_goals"])
    m.loc[m.status.ne("played"), ["home_goals", "away_goals"]] = np.nan
    m["home_team"], m["away_team"] = m.home_club_id, m.away_club_id
    m["kickoff_time"], m["postponed"] = "15:00", False
    for side in ("home", "away"):
        for c in ["shots_on_target", "xg", "possession", "pass_accuracy", "big_chances", "shots_inside_box",
                  "touches_opp_box", "fm_xgot"]:
            m[f"{side}_{c}"] = np.nan
    for b in ["avg", "b365"]:
        for s in ["home", "draw", "away"]:
            m[f"{b}_{s}_odds"] = np.nan
    return m


def test_first_fixture_of_a_new_season_gets_regressed_elo_even_before_any_match_is_played():
    pre = F.build_features(season_rows(False)).set_index("match_id")
    live = F.build_features(season_rows(True)).set_index("match_id")
    # S2_1 is the first match of 2026/27: same Elo whether it is still upcoming or already played
    assert pre.loc["S2_1", "elo_diff"] == live.loc["S2_1", "elo_diff"]
    # and it is the regressed value: 0.8 x the gap at the end of 2025/26
    end_gap = live.loc["S1_2", "elo_diff"]          # BBB - AAA before S1_2
    s1_2_delta = F.ELO_K * F.elo_multiplier(-2) * (0.0 - live.loc["S1_2", "elo_home_win_prob"])
    gap_aaa_bbb = -(end_gap + 2 * s1_2_delta)      # AAA - BBB after S1_2
    assert np.isclose(pre.loc["S2_1", "elo_diff"], F.ELO_CARRY * gap_aaa_bbb)


def test_upcoming_rows_never_move_elo():
    pre = F.build_features(season_rows(False)).set_index("match_id")
    assert pre.loc["S2_2", "elo_diff"] == -pre.loc["S2_1", "elo_diff"]
