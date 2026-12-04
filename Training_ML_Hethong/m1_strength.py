"""Module 1. Sức mạnh thật - Ridge regression of the rest-of-season points per match.

Unit: one completed team-season at a cut point (after 10 and after 19 matches, Readiness/config/readiness.json).
Target: points per match over the rest of the season. Inputs: the ones the readiness gate allows for 'strength'
(ppg always; elo, fm_xgd_pg, sot_diff_pg, bc_diff_pg, gd_pg ...). The input set and the Ridge alpha are chosen on dev
(seasons of config/splits.json 'dev'), every candidate set judged on the same dev rows. One test evaluation on the
completed test seasons, compared with two baselines: 'ppg only' (Ridge) and 'keeps its current ppg' (no model).
Production model: refit on every completed season; serving = the running season after its latest match.
"""
from __future__ import annotations

from itertools import combinations

import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from common import ModuleResult, linear_weights, metric_rows, next_elo, r2, team_matches

NAME = "strength"
ALPHAS = [0.1, 1.0, 10.0]
SEASON_MATCHES = 38


SERVE_MIN_COVER = 0.8          # serving: a statistic may miss in <= 20 % of the matches (latest ones wait for a source)
FALLBACK = ["ppg", "elo"]       # always available: served when a team lacks one of the main inputs


def _inputs(a: pd.DataFrame, min_cover: float = 1.0) -> dict:
    """Per-match means over the matches a. Training: every match must have the statistic (as the readiness gate);
    serving: at least min_cover of them (the newest matches can still wait for football-data / FotMob)."""
    def per(x, y):
        ok = a[x].notna() & a[y].notna()
        return (a[x] - a[y])[ok].mean() if len(a) and ok.mean() >= min_cover else np.nan
    return {"ppg": a.pts.mean(), "gd_pg": (a.gf - a.ga).mean(), "xgd_pg": per("xg", "xga"),
            "fm_xgd_pg": per("fm_xg", "fm_xga"), "sot_diff_pg": per("sot", "sot_a"), "bc_diff_pg": per("bc", "bc_a")}


def build_frame(tm: pd.DataFrame, cutoffs: list[int], current: str) -> pd.DataFrame:
    """One row per (completed team-season, cutoff) - same definition as readiness_modules.strength_frame."""
    rows = []
    for (season, team), g in tm[tm.season.ne(current)].groupby(["season", "team"], sort=False):
        g = g.sort_values("date")
        if len(g) < max(cutoffs) + 10:
            continue
        for c in cutoffs:
            a, b = g.iloc[:c], g.iloc[c:]
            rows.append({"season": season, "ss": int(a.ss.iloc[0]), "team": team, "cutoff": c, **_inputs(a),
                         "elo": b.elo.iloc[0], "rest_ppg": b.pts.mean(), "n_rest": len(b)})
    return pd.DataFrame(rows)


def current_frame(tm: pd.DataFrame, f: pd.DataFrame, current: str) -> pd.DataFrame:
    """The running season now: inputs over every match played so far, Elo before the next match."""
    elo_now = next_elo(f)
    rows = []
    for team, g in tm[tm.season.eq(current)].groupby("team"):
        g = g.sort_values("date")
        rows.append({"season": current, "team": team, "played": len(g), "points": int(g.pts.sum()),
                     "goal_diff": int((g.gf - g.ga).sum()), **_inputs(g, SERVE_MIN_COVER),
                     "elo": elo_now.get(team, g.elo.iloc[-1])})
    return pd.DataFrame(rows)


def _fit(d: pd.DataFrame, feats: list[str], alpha: float) -> Pipeline:
    return Pipeline([("sc", StandardScaler()), ("ridge", Ridge(alpha=alpha))]).fit(d[feats], d.rest_ppg)


def _scores(y, p, ppg, groups) -> dict:
    y, p, ppg = map(np.asarray, (y, p, ppg))
    rho = [spearmanr(y[idx], p[idx])[0] for idx in pd.Series(range(len(y))).groupby(np.asarray(groups)).indices.values()
           if len(idx) > 5]
    moved = np.abs(y - ppg) >= 0.1             # teams whose rest-of-season form really moved
    return {"r2": r2(y, p), "mae": float(np.abs(y - p).mean()), "rmse": float(np.sqrt(((y - p) ** 2).mean())),
            "spearman_per_season": float(np.mean(rho)) if rho else np.nan,
            "direction_accuracy": float((np.sign(p - ppg)[moved] == np.sign(y - ppg)[moved]).mean())}


def select(sf: pd.DataFrame, allowed: list[str], splits: dict, min_rows: int):
    """Every input set {ppg} + subset of the allowed extras, alpha grid; scored on one common dev set."""
    extras = [c for c in allowed if c != "ppg"]
    train = sf[sf.ss.between(*splits["train"])]
    dev = sf[sf.ss.between(*splits["dev"])].dropna(subset=allowed + ["rest_ppg"])
    trials = []
    for k in range(len(extras) + 1):
        for combo in combinations(extras, k):
            feats = ["ppg", *combo]
            tr = train.dropna(subset=feats + ["rest_ppg"])
            if len(tr) < min_rows:
                trials.append({"features": ",".join(feats), "alpha": np.nan, "n_train": len(tr), "dev_mse": np.nan,
                               "note": f"chỉ {len(tr)} dòng train (< {min_rows})"})
                continue
            for a in ALPHAS:
                mse = float(((dev.rest_ppg - _fit(tr, feats, a).predict(dev[feats])) ** 2).mean())
                trials.append({"features": ",".join(feats), "alpha": a, "n_train": len(tr), "dev_mse": mse, "note": ""})
    t = pd.DataFrame(trials)
    ok = t.dropna(subset=["dev_mse"]).assign(k=lambda d: d.features.str.count(",")).sort_values(["dev_mse", "k"])
    best = ok.iloc[0]
    return best.features.split(","), float(best.alpha), t, len(dev)


def train(data, gate, cfg) -> ModuleResult:
    sc = cfg.get("strength", {"cutoffs": [10, 19], "min_train_rows": 60})
    tm = team_matches(data.matches, data.features, [])
    sf = build_frame(tm, sc["cutoffs"], data.current_season)
    allowed = [c for c in gate.module_features(NAME) if c in sf]
    sp = gate.splits
    feats, alpha, trials, n_dev = select(sf, allowed, sp, sc["min_train_rows"])
    print(f"  [1] sức mạnh: chọn {feats} (alpha={alpha}) trên {n_dev} dòng dev; thử {len(trials)} tổ hợp")

    # one test evaluation: fit on train + dev, test = completed seasons from test_from
    trdev = sf[sf.ss <= sp["dev"][1]]
    test = sf[sf.ss >= sp["test_from"]].dropna(subset=feats + ["rest_ppg"])
    main = _fit(trdev.dropna(subset=feats + ["rest_ppg"]), feats, alpha)
    base = _fit(trdev.dropna(subset=["ppg", "rest_ppg"]), ["ppg"], alpha)
    groups = test.season + "_" + test.cutoff.astype(str)
    p_main, p_base = main.predict(test[feats]), base.predict(test[["ppg"]])
    p_fb = _fit(trdev.dropna(subset=FALLBACK + ["rest_ppg"]), FALLBACK, alpha).predict(test[FALLBACK])
    metrics = []
    for model, p in [("main " + "+".join(feats), p_main), ("fallback " + "+".join(FALLBACK), p_fb),
                     ("baseline ppg (Ridge)", p_base),
                     ("baseline giữ nguyên ppg", test.ppg.to_numpy())]:
        sc_ = _scores(test.rest_ppg, p, test.ppg, groups)
        if model.startswith("baseline giữ"):
            sc_["direction_accuracy"] = np.nan          # never predicts a change: direction is undefined
        metrics += metric_rows(NAME, model, sc_, len(test))
    tp = test[["season", "team", "cutoff", "ppg", "rest_ppg"] + [c for c in feats if c != "ppg"]].copy()
    tp["pred_rest_ppg"], tp["pred_baseline_ppg"] = p_main.round(3), p_base.round(3)

    # production: every completed season
    prod = sf.dropna(subset=feats + ["rest_ppg"])
    prod_fb = sf.dropna(subset=FALLBACK + ["rest_ppg"])
    model = {"features": feats, "alpha": alpha, "pipe": _fit(prod, feats, alpha), "rows": len(prod),
             "trained_until": prod.season.max(), "fallback_features": FALLBACK,
             "fallback_pipe": _fit(prod_fb, FALLBACK, alpha)}
    w = pd.concat([linear_weights(model["pipe"], feats, NAME, "ridge main (production)", "rest_ppg"),
                   linear_weights(model["fallback_pipe"], FALLBACK, NAME, "ridge fallback (production)", "rest_ppg")],
                  ignore_index=True)
    sf.attrs["selection"] = trials
    return ModuleResult(NAME, model, {"inputs": feats, "allowed_by_gate": allowed},
                        {"alpha": alpha, "cutoffs": sc["cutoffs"], "selection_trials": len(trials)},
                        metrics, w, sf, tp, notes=[f"dev: {n_dev} dòng chung cho mọi tổ hợp",
                                                   f"train production: {len(prod)} dòng đến {prod.season.max()}"])


def verdict(table_rank: int, true_rank: int) -> str:
    gap = table_rank - true_rank
    if gap >= 3:
        return f"Đội đang chơi tốt hơn kết quả: tầm thật khoảng hạng {true_rank}, đang đứng hạng {table_rank}"
    if gap <= -3:
        return f"Thành tích đang cao hơn cách đội chơi: tầm thật khoảng hạng {true_rank}, đang đứng hạng {table_rank}"
    return f"Thứ hạng phản ánh đúng sức mạnh (tầm thật khoảng hạng {true_rank})"


def predict(model: dict, data) -> pd.DataFrame:
    tm = team_matches(data.matches, data.features, [])
    cur = current_frame(tm, data.features, data.current_season)
    feats, fb = model["features"], model["fallback_features"]
    ok = cur[feats].notna().all(axis=1)
    cur["model_variant"] = np.where(ok, "main", "fallback")
    cur["missing_inputs"] = [", ".join(c for c in feats if pd.isna(r[c])) for _, r in cur.iterrows()]
    if ok.any():
        cur.loc[ok, "pred_rest_ppg"] = model["pipe"].predict(cur.loc[ok, feats])
    if (~ok).any():
        cur.loc[~ok, "pred_rest_ppg"] = model["fallback_pipe"].predict(cur.loc[~ok, fb])
    cur["remaining"] = SEASON_MATCHES - cur.played
    cur["projected_points"] = (cur.points + cur.pred_rest_ppg * cur.remaining).round(1)
    order = cur.sort_values(["points", "goal_diff"], ascending=False).index
    cur.loc[order, "table_rank"] = np.arange(1, len(cur) + 1)
    cur["table_rank"] = cur.table_rank.astype(int)
    cur["true_strength_rank"] = cur.pred_rest_ppg.rank(ascending=False, method="min").astype("Int64")
    cur["projected_rank"] = cur.projected_points.rank(ascending=False, method="min").astype("Int64")
    cur["verdict"] = [verdict(int(a), int(b)) if pd.notna(b) else "thiếu dữ liệu đầu vào"
                      for a, b in zip(cur.table_rank, cur.true_strength_rank)]
    cur["inputs"] = ",".join(feats)
    cols = ["season", "team", "played", "points", "goal_diff", "table_rank", "pred_rest_ppg", "true_strength_rank",
            "projected_points", "projected_rank", "verdict", "model_variant", "missing_inputs", "inputs"] + [c for c in feats if c != "ppg"] + ["ppg"]
    return cur[cols].sort_values("table_rank").round(3)
