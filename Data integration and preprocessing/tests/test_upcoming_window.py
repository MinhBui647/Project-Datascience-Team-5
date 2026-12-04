"""Upcoming-fixture window: 5 gameweeks, sliding one gameweek forward 2 days before a new gameweek starts.
Run from the project root:  python -m pytest "Data integration and preprocessing/tests" -q
"""
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import update_current_season as ucs  # noqa: E402

# gameweek g starts on Saturday 2026-08-15 + 7 * (g - 1) days, 12:30 UTC
FIRST = pd.Series({g: pd.Timestamp("2026-08-15 12:30", tz="UTC") + pd.Timedelta(days=7 * (g - 1)) for g in range(1, 39)})
NOW = lambda s: pd.Timestamp(s, tz="UTC")


def test_window_has_five_gameweeks():
    focus, rounds, _ = ucs.upcoming_window(FIRST, NOW("2026-11-25 10:00"))   # Wednesday, gameweek 15 started 21/11
    assert focus == 15 and rounds == [15, 16, 17, 18, 19]


def test_window_slides_exactly_two_days_before_the_next_gameweek():
    gw16 = FIRST[16]                                                          # Saturday 28/11 12:30
    before = ucs.upcoming_window(FIRST, gw16 - pd.Timedelta(days=2, seconds=1))
    at = ucs.upcoming_window(FIRST, gw16 - pd.Timedelta(days=2))
    assert before[1] == [15, 16, 17, 18, 19] and at[1] == [16, 17, 18, 19, 20]
    assert before[2] == gw16 - pd.Timedelta(days=2)                          # next shift is announced


def test_before_the_season_the_window_starts_at_gameweek_one():
    focus, rounds, _ = ucs.upcoming_window(FIRST, NOW("2026-07-01"))
    assert focus == 1 and rounds == [1, 2, 3, 4, 5]


def test_end_of_season_window_is_shorter():
    focus, rounds, nxt = ucs.upcoming_window(FIRST, FIRST[37] - pd.Timedelta(days=1))
    assert rounds == [37, 38] and nxt == FIRST[38] - pd.Timedelta(days=2)


def _fixtures():
    rows = []
    for g in range(14, 22):
        for i in range(2):
            rows.append({"gameweek": g, "home_club_id": f"H{g}{i}", "away_club_id": f"A{g}{i}",
                         "kickoff_utc": FIRST[g] + pd.Timedelta(hours=i), "date": "", "kickoff_time": ""})
    return pd.DataFrame(rows)


def test_upcoming_matches_keeps_window_and_postponed(monkeypatch):
    monkeypatch.setattr(ucs, "base_row", lambda h, a: {"match_id": f"{h}_{a}", "home_club_id": h, "away_club_id": a})
    fx = _fixtures()
    fx.loc[fx.gameweek.eq(14) & fx.home_club_id.eq("H141"), "kickoff_utc"] = FIRST[14] + pd.Timedelta(days=1)
    played = {f"{h}_{a}" for h, a, g in zip(fx.home_club_id, fx.away_club_id, fx.gameweek)
              if g <= 15 and h != "H141"}                                   # one gameweek-14 match has no result
    up, w = ucs.upcoming_matches(fx, played, NOW("2026-11-25 10:00"))
    gws = sorted(set(fx.set_index("home_club_id").loc[up.home_club_id, "gameweek"]))
    assert w["window_rounds"] == [15, 16, 17, 18, 19] and gws == [14, 16, 17, 18, 19]
    assert up.set_index("home_club_id").loc["H141", "postponed"]              # kicked off > 1 day ago, no result
    assert not up.set_index("home_club_id").loc["H160", "postponed"]
