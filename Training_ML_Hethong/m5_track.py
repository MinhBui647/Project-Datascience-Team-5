"""Module 5. Bảng kiểm chứng - how often the system was right (no training).

Joins the system's own prediction history (outputs/predictions_history.csv for 4a, outputs/lineup_history.csv for
4b) with the real results in matches.csv / player_matches.csv. A hit rate is published only once at least
track.min_resolved matches are resolved (Readiness/config/readiness.json), as the readiness gate requires.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

import readiness_gate as rg

NAME = "track"


def kickoff_utc(date: pd.Series, kickoff_time: pd.Series | None = None) -> pd.Series:
    """Kick-off in UTC from the English local date / time (missing time -> 00:00 local: the conservative bound)."""
    t = kickoff_time.fillna("00:00") if kickoff_time is not None else "00:00"
    local = pd.to_datetime(date.astype(str) + " " + t, errors="coerce")
    return local.dt.tz_localize("Europe/London", ambiguous="NaT", nonexistent="shift_forward").dt.tz_convert("UTC")


def before_kickoff(h: pd.DataFrame, keys: list[str]) -> pd.DataFrame:
    """Latest prediction made BEFORE kick-off for every key. A prediction written after kick-off (e.g. the result
    was late in the source and predict.py ran again) is never scored: it is not a prediction any more."""
    made = pd.to_datetime(h.generated_at, utc=True, errors="coerce")
    ko = kickoff_utc(h.date, h.kickoff_time if "kickoff_time" in h else None)
    h = h[made < ko].assign(_made=made[made < ko])
    return h.sort_values("_made").drop_duplicates(keys, keep="last").drop(columns="_made")


def match_record(m: pd.DataFrame) -> pd.DataFrame:
    hist = rg.OUTPUTS / "predictions_history.csv"
    if not hist.exists():
        return pd.DataFrame()
    h = before_kickoff(pd.read_csv(hist), ["match_id"])
    res = m[m.status.eq("played")][["match_id", "result", "home_goals", "away_goals"]]
    j = h.merge(res, on="match_id")
    if j.empty:
        return j
    fav_home = j.p_home >= j.p_away
    j["concluded"] = j.conclusion.str.endswith("sẽ không thua")
    j["conclusion_right"] = np.where(fav_home, j.result.ne("A"), j.result.ne("H"))
    j["result_right"] = j.pred_result.eq(j.result)
    j["score_right"] = j.likeliest_score.eq(j.home_goals.astype(int).astype(str) + "-" + j.away_goals.astype(int).astype(str))
    return j


def lineup_record(pm: pd.DataFrame | None) -> pd.DataFrame:
    hist = rg.OUTPUTS / "lineup_history.csv"
    if pm is None or not hist.exists():
        return pd.DataFrame()
    h = before_kickoff(pd.read_csv(hist), ["match_id", "club_id", "name"])
    return h.merge(pm[["match_id", "club_id", "name", "starts"]].dropna(subset=["starts"]),
                   on=["match_id", "club_id", "name"])


def summary(m: pd.DataFrame, pm: pd.DataFrame | None, min_resolved: int) -> pd.DataFrame:
    rows = []
    j = match_record(m)
    n = len(j)
    publish = n >= min_resolved
    rows.append({"what": "4a: trận đã có kết quả", "n": n, "value": n, "publish": publish})
    if n:
        c = j[j.concluded]
        rows += [{"what": "4a: kết luận 'không thua' đúng", "n": len(c),
                  "value": float(c.conclusion_right.mean()) if len(c) else np.nan, "publish": publish},
                 {"what": "4a: đoán đúng thắng/hòa/thua", "n": n, "value": float(j.result_right.mean()), "publish": publish},
                *([{"what": "4a: kết luận 'không thua' mức cao đúng", "n": int(j.conclusion_level.eq("cao").sum()),
                    "value": float(j[j.conclusion_level.eq("cao")].conclusion_right.mean())
                    if j.conclusion_level.eq("cao").any() else np.nan, "publish": publish}]
                  if "conclusion_level" in j else []),
                 {"what": "4a: đoán đúng tỉ số", "n": n, "value": float(j.score_right.mean()), "publish": publish}]
    lu = lineup_record(pm)
    if len(lu):
        sure = lu[lu.status.eq("chắc chắn đá chính")]
        xi = lu[lu.rank_in_club <= 11].groupby(["match_id", "club_id"]).starts.sum()
        pub = xi.size >= min_resolved
        rows += [{"what": "4b: 'chắc chắn đá chính' đúng", "n": len(sure),
                  "value": float(sure.starts.mean()) if len(sure) else np.nan, "publish": pub},
                 {"what": "4b: số cầu thủ đá chính đoán đúng / 11", "n": int(xi.size), "value": float(xi.mean()),
                  "publish": pub}]
    out = pd.DataFrame(rows)
    out["note"] = np.where(out.publish, "", f"chưa công bố: cần ít nhất {min_resolved} trận đã có kết quả")
    return out
