"""Module 3. Độ khó lịch thi đấu - how hard the next 5 matches are.

Difficulty of a 5-match window = mean Elo of the opponents, +home_adv when the team plays away, -home_adv at home
(config/readiness.json schedule.home_adv_elo = features.py). Same windows as the readiness check.
Model (weights the web shows as "điểm kỳ vọng"): linear regression  points in the window ~ own Elo + difficulty,
learnt on train + dev windows; baseline = own Elo only. One test evaluation on the test-season windows.
Serving: every club's next 5 upcoming matches -> difficulty, rank 1-20 (1 = hardest), expected points.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

from common import ModuleResult, linear_weights, metric_rows, next_elo, r2, team_matches

NAME = "schedule"


def windows(tm: pd.DataFrame, h: int, adv: float) -> pd.DataFrame:
    rows = []
    for (season, team), g in tm.dropna(subset=["elo", "opp_elo"]).groupby(["season", "team"], sort=False):
        g = g.sort_values("date")
        for i in range(h, len(g) - h + 1, h):
            w = g.iloc[i:i + h]
            rows.append({"season": season, "ss": int(g.ss.iloc[0]), "team": team, "start_match": i + 1,
                         "own": g.elo.iloc[i], "difficulty": (w.opp_elo + np.where(w.is_home, -adv, adv)).mean(),
                         "n_home": int(w.is_home.sum()), "points": int(w.pts.sum())})
    return pd.DataFrame(rows)


def partial_corr(d: pd.DataFrame) -> tuple[float, np.ndarray]:
    A = np.c_[np.ones(len(d)), d.own]
    r1 = d.points - A @ np.linalg.lstsq(A, d.points, rcond=None)[0]
    r2_ = d.difficulty - A @ np.linalg.lstsq(A, d.difficulty, rcond=None)[0]
    return float(np.corrcoef(r1, r2_)[0, 1]), np.asarray(r2_)


def train(data, gate, cfg) -> ModuleResult:
    sc = cfg.get("schedule", {"horizon": 5, "home_adv_elo": 65})
    h, adv = sc["horizon"], sc["home_adv_elo"]
    tm = team_matches(data.matches, data.features, [])
    W = windows(tm, h, adv)
    sp = gate.splits
    trdev, test = W[W.ss <= sp["dev"][1]], W[W.ss >= sp["test_from"]]
    full = LinearRegression().fit(trdev[["own", "difficulty"]], trdev.points)
    base = LinearRegression().fit(trdev[["own"]], trdev.points)
    p_full, p_base = full.predict(test[["own", "difficulty"]]), base.predict(test[["own"]])
    pc, resid = partial_corr(test)
    q = np.quantile(resid, [0.2, 0.8])
    metrics = metric_rows(NAME, "điểm ~ Elo bản thân + độ khó lịch", {
        "r2": r2(test.points, p_full), "mae": float(np.abs(test.points - p_full).mean()),
        "partial_corr_difficulty_points": pc,
        "points_easiest20": float(test.points[resid <= q[0]].mean()),
        "points_hardest20": float(test.points[resid >= q[1]].mean()),
        "points_per_100_elo_difficulty": float(full.coef_[1] * 100)}, len(test))
    metrics += metric_rows(NAME, "baseline điểm ~ Elo bản thân", {
        "r2": r2(test.points, p_base), "mae": float(np.abs(test.points - p_base).mean())}, len(test))
    print(f"  [3] độ khó lịch: {len(trdev)} chuỗi {h} trận học, {len(test)} chuỗi test; "
          f"{full.coef_[1] * 100:+.2f} điểm / 100 Elo độ khó")
    prod = LinearRegression().fit(W[["own", "difficulty"]], W.points)
    model = {"reg": prod, "horizon": h, "home_adv": adv, "rows": len(W)}
    tp = test.assign(pred_points=p_full.round(2), pred_baseline=p_base.round(2))
    return ModuleResult(NAME, model, {"inputs": ["own_elo", "difficulty"], "from_gate": gate.module_features(NAME)},
                        {"horizon": h, "home_adv_elo": adv}, metrics,
                        linear_weights(prod, ["own", "difficulty"], NAME, "linear (production)", "points_in_window"),
                        W, tp)


def predict(model: dict, data) -> pd.DataFrame:
    h, adv = model["horizon"], model["home_adv"]
    up = data.features[data.features.status.eq("upcoming")].sort_values(["date", "kickoff_time"])
    if up.empty:
        return pd.DataFrame()
    rows = pd.concat([
        up.assign(team=up.home_team, opp=up.away_team, opp_elo=up.away_elo, is_home=True),
        up.assign(team=up.away_team, opp=up.home_team, opp_elo=up.home_elo, is_home=False)])
    rows = rows.sort_values(["date", "kickoff_time"]).groupby("team").head(h)
    elo_now = next_elo(data.features)
    out = []
    for team, g in rows.groupby("team"):
        eff = g.opp_elo + np.where(g.is_home, -adv, adv)
        own = float(elo_now.get(team, np.nan))
        out.append({"team": team, "n_matches": len(g), "n_home": int(g.is_home.sum()),
                    "difficulty": round(float(eff.mean()), 1), "own_elo": round(own, 1),
                    "first_date": g.date.iloc[0], "last_date": g.date.iloc[-1],
                    "opponents": ", ".join(f"{o} ({'nhà' if hm else 'khách'})" for o, hm in zip(g.opp, g.is_home)),
                    "hardest_opponent": g.opp.iloc[int(np.argmax(eff.to_numpy()))]})
    if not out:
        return pd.DataFrame()
    d = pd.DataFrame(out)
    d["difficulty_rank"] = d.difficulty.rank(ascending=False, method="min").astype(int)      # 1 = hardest
    # the regression predicts the points of a FULL window of h matches; a club with fewer fixtures in the schedule
    # (window not complete yet) gets the same rate over its own number of matches
    full = model["reg"].predict(d[["own_elo"]].rename(columns={"own_elo": "own"}).assign(difficulty=d.difficulty))
    d["expected_points"] = (full * d.n_matches / h).round(1)
    d["complete_window"] = d.n_matches >= h
    d["verdict"] = [f"Lịch {h} trận tới khó thứ {r}/{len(d)}" + ("" if ok else f" (mới có {n} trận trong lịch)")
                    for r, ok, n in zip(d.difficulty_rank, d.complete_window, d.n_matches)]
    return d.sort_values("difficulty_rank")
