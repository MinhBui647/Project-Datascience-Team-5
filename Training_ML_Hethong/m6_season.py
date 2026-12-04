"""Module 6. Mô phỏng mùa giải - xác suất vô địch / top 4 / xuống hạng, điểm và thứ hạng cuối mùa của mỗi đội.

Question the web answers: "đội tôi còn bao nhiêu cơ hội vô địch, vào top 4, hay xuống hạng?".

How:
  * the remaining fixtures of the season = every ordered pair of its 20 clubs not played yet (double round robin);
  * each fixture gets the expected goals (lam_h, lam_a) of the 4a goals model, from the clubs' state TODAY
    (pairs.py: the same features and serving rule as the predictions of scheduled matches);
  * N_SIMS seasons are simulated: goals ~ Poisson(lam), with a per-simulation team-strength shock
    lam_h * exp(e_home - e_away), e ~ N(0, sigma). The shock carries what a frozen state cannot know (form, injuries,
    transfers over the coming months; evaluate_system.py mục 2 shows a frozen state loses accuracy after 4-8 weeks);
  * table order: points, goal difference, goals scored, then random.
sigma is chosen by BACKTEST on the rolling dev seasons (ROLLING_FROM .. last dev season, each simulated with a 4a model
trained on the seasons before it, state frozen at 4 points of the season: before it, after 10 / 19 / 29 rounds),
minimising the ranked probability score of the final positions. The test seasons (complete ones from test_from) are
measured once with that sigma. Dixon-Coles rho is not used in the simulation (its effect on a season table is tiny).
"""
from __future__ import annotations

from itertools import permutations

import numpy as np
import pandas as pd

import pairs
from common import ModuleResult, metric_rows
from m4a_match import ROLLING_FROM, Variant

NAME = "season"
N_SIMS = 20_000
N_SIMS_BACKTEST = 5_000
SIGMA_GRID = [0.0, 0.05, 0.10, 0.15, 0.20]
CUT_ROUNDS = [0, 10, 19, 29]          # state frozen before the season, after 10 / 19 / 29 rounds
TOP = {"title": 1, "top4": 4}
RELEGATED = 3


# ---------------------------------------------------------------- simulation core
def table_so_far(played: pd.DataFrame, teams: list[str]) -> pd.DataFrame:
    rows = pd.concat([pd.DataFrame({"team": played.home_club_id, "gf": played.home_goals, "ga": played.away_goals}),
                      pd.DataFrame({"team": played.away_club_id, "gf": played.away_goals, "ga": played.home_goals})])
    rows["pts"] = np.select([rows.gf > rows.ga, rows.gf == rows.ga], [3, 1], 0)
    t = rows.groupby("team").agg(played=("pts", "size"), pts=("pts", "sum"), gf=("gf", "sum"), ga=("ga", "sum"))
    return t.reindex(teams).fillna(0)


def simulate(base: pd.DataFrame, home_idx, away_idx, lh, la, sigma: float, n: int, seed: int = 42):
    """-> (final positions n x T (1 = champion), final points n x T)."""
    rng = np.random.default_rng(seed)
    T, F = len(base), len(lh)
    eps = rng.normal(0.0, sigma, (n, T)) if sigma > 0 else np.zeros((n, T))
    shock = np.exp(eps[:, home_idx] - eps[:, away_idx]) if F else np.ones((n, 0))
    hg = rng.poisson(np.asarray(lh)[None, :] * shock)
    ag = rng.poisson(np.asarray(la)[None, :] / shock)
    H = np.zeros((F, T)); H[np.arange(F), home_idx] = 1
    A = np.zeros((F, T)); A[np.arange(F), away_idx] = 1
    hp = np.where(hg > ag, 3, np.where(hg == ag, 1, 0))
    ap = np.where(ag > hg, 3, np.where(hg == ag, 1, 0))
    pts = base.pts.to_numpy()[None, :] + hp @ H + ap @ A
    gf = base.gf.to_numpy()[None, :] + hg @ H + ag @ A
    ga = base.ga.to_numpy()[None, :] + ag @ H + hg @ A
    key = pts * 1e7 + (gf - ga + 500) * 1e4 + gf * 10 + rng.random((n, T))
    order = np.argsort(-key, axis=1)
    pos = np.empty_like(order)
    pos[np.arange(n)[:, None], order] = np.arange(1, T + 1)[None, :]
    return pos, pts


def summarise(pos: np.ndarray, pts: np.ndarray, base: pd.DataFrame) -> tuple[pd.DataFrame, np.ndarray]:
    T = pos.shape[1]
    probs = np.stack([(pos == r).mean(0) for r in range(1, T + 1)], axis=1)        # team x rank
    out = pd.DataFrame({"club_id": base.index, "played": base.played.astype(int).values,
                        "points": base.pts.astype(int).values, "goal_diff": (base.gf - base.ga).astype(int).values,
                        "exp_points": pts.mean(0).round(1), "points_p10": np.percentile(pts, 10, axis=0),
                        "points_p90": np.percentile(pts, 90, axis=0), "exp_rank": pos.mean(0).round(1),
                        "p_title": (pos <= TOP["title"]).mean(0), "p_top4": (pos <= TOP["top4"]).mean(0),
                        "p_relegation": (pos > T - RELEGATED).mean(0),
                        "most_likely_rank": probs.argmax(1) + 1, "p_most_likely_rank": probs.max(1)})
    return out, probs


def rps(probs: np.ndarray, actual_rank: np.ndarray) -> float:
    """Ranked probability score of the final positions, mean over teams (0 = perfect)."""
    T = probs.shape[1]
    cum = np.cumsum(probs, axis=1)
    obs = (np.arange(1, T + 1)[None, :] >= actual_rank[:, None]).astype(float)
    return float(((cum - obs) ** 2).sum(1).mean() / (T - 1))


# ---------------------------------------------------------------- 4a goals for the remaining fixtures
def expected_goals(variants: dict, d: pd.DataFrame) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """lam_h, lam_a of every row with the serving rule: main if every main input is present, else fallback."""
    from m4a_match import blend_predict
    main = variants["main"]
    feats = sorted(set(main.lr_feats) | set(main.poi_feats))
    use_main = d[feats].notna().all(1).to_numpy()
    lh, la = np.zeros(len(d)), np.zeros(len(d))
    for mask, name in ((use_main, "main"), (~use_main, "fallback")):
        if mask.any():
            _, _, lh[mask], la[mask] = blend_predict(variants, name, d[mask])
    return lh, la, use_main


def season_frame(matches: pd.DataFrame, season: str):
    s = matches[matches.season.eq(season)]
    teams = sorted(set(s.home_club_id) | set(s.away_club_id))
    return s, teams


# ---------------------------------------------------------------- backtest (train)
def backtest(data, variants_for, seasons: list[int], sigmas: list[float], n: int) -> pd.DataFrame:
    """One row per (season, cut, sigma): RPS of final positions, Brier of title / top 4 / relegation, points MAE."""
    m = data.matches
    rows = []
    for ss in seasons:
        season = f"{ss}/{str(ss + 1)[-2:]}"
        s, teams = season_frame(m, season)
        if len(s) < 380 or not s.status.eq("played").all():
            continue                                              # only complete seasons can be scored
        final = table_so_far(s, teams)
        key = final.pts * 1e6 + (final.gf - final.ga + 500) * 1e3 + final.gf
        actual = key.rank(ascending=False, method="first").astype(int).to_numpy()
        variants = variants_for(ss)
        dates = pd.to_datetime(s.date).sort_values().reset_index(drop=True)
        for k in CUT_ROUNDS:
            cut = dates.iloc[min(k * 10, len(dates) - 1)]
            played = s[pd.to_datetime(s.date) < cut]
            ff = pairs.frozen_features(m, cut, season).set_index("match_id").loc[s.match_id[pd.to_datetime(s.date) >= cut]]
            ff["ss"] = ss
            lh, la, _ = expected_goals(variants, ff)
            idx = {t: i for i, t in enumerate(teams)}
            hi, ai = ff.home_club_id.map(idx).to_numpy(), ff.away_club_id.map(idx).to_numpy()
            base = table_so_far(played, teams)
            remaining = 38 - base.played.to_numpy()
            naive = base.pts.to_numpy() + np.where(base.played > 0, base.pts / base.played.replace(0, 1), 1.37) * remaining
            for sg in sigmas:
                pos, pts = simulate(base, hi, ai, lh, la, sg, n)
                summ, probs = summarise(pos, pts, base)
                ev = {f"brier_{e}": float(((summ[f"p_{e}"].to_numpy() - (actual <= r)) ** 2).mean()) for e, r in TOP.items()}
                ev["brier_relegation"] = float(((summ.p_relegation.to_numpy() - (actual > len(teams) - RELEGATED)) ** 2).mean())
                done = remaining > 0
                rows.append({"season": season, "ss": ss, "cut_round": k, "sigma": sg, "rps": rps(probs, actual), **ev,
                             "points_mae": float(np.abs(summ.exp_points.to_numpy() - final.pts.to_numpy()).mean()),
                             "naive_points_mae": float(np.abs(naive - final.pts.to_numpy()).mean()),
                             "rest_ppg_mae": float(np.abs((summ.exp_points.to_numpy() - base.pts.to_numpy())[done] / remaining[done]
                                                          - (final.pts.to_numpy() - base.pts.to_numpy())[done] / remaining[done]).mean())
                             if done.any() else np.nan,
                             "p_title_of_champion": float(summ.p_title.to_numpy()[actual == 1][0]),
                             "coverage_p10_p90": float(((final.pts.to_numpy() >= summ.points_p10) &
                                                        (final.pts.to_numpy() <= summ.points_p90)).mean())})
        print(f"       mô phỏng: {season} xong", flush=True)
    return pd.DataFrame(rows)


def train(data, gate, cfg, match_result) -> ModuleResult:
    if match_result is None:
        raise ValueError("cần mô hình 4a")
    sp = gate.splits
    prod = match_result.model
    f = data.features
    played = f[f.status.eq("played") & f.result.isin(["H", "D", "A"])]
    cache = {}

    def variants_for(ss: int) -> dict:                          # 4a trained only on the seasons before ss
        if ss not in cache:
            tr = played[played.ss < ss]
            cache[ss] = {k: Variant(v.lr_feats, v.poi_feats, v.C, v.alpha, getattr(v, "source", "logistic")).fit(tr)
                         for k, v in (("main", prod["main"]), ("fallback", prod["fallback"]))}
            own, w = prod.get("own"), prod.get("own_weight", 1.0)
            start = match_result.features.get("own_model", {}).get("train_from")
            if own is not None and w < 1 and start is not None:
                cache[ss]["own"] = Variant(own.lr_feats, own.poi_feats, own.C, own.alpha, own.source).fit(tr[tr.ss >= start])
                cache[ss]["own_weight"] = w
        return cache[ss]

    dev_seasons = list(range(ROLLING_FROM, sp["dev"][1] + 1))
    test_seasons = sorted(int(x) for x in played.ss.unique() if x >= sp["test_from"])
    print(f"  [6] mô phỏng mùa giải: chọn sigma trên {dev_seasons[0]}-{dev_seasons[-1]}, đo trên {test_seasons}")
    bt_dev = backtest(data, variants_for, dev_seasons, SIGMA_GRID, N_SIMS_BACKTEST)
    by_sigma = bt_dev.groupby("sigma").rps.mean()
    sigma = float(by_sigma.idxmin())
    bt_test = backtest(data, variants_for, test_seasons, sorted({0.0, sigma}), N_SIMS_BACKTEST)
    print(f"       sigma = {sigma} (RPS dev: " + ", ".join(f"{k}: {v:.4f}" for k, v in by_sigma.items()) + ")")

    metrics = []
    for (sg, k), g in bt_test.groupby(["sigma", "cut_round"]):
        label = f"mô phỏng (sigma {sg})" + (" - được chọn" if sg == sigma else "")
        metrics += metric_rows(NAME, label, {c: g[c].mean() for c in ["rps", "brier_title", "brier_top4",
                                                                     "brier_relegation", "points_mae", "naive_points_mae",
                                                                     "rest_ppg_mae", "p_title_of_champion",
                                                                     "coverage_p10_p90"]},
                               len(g) * 20, f"sau {k} vòng" if k else "trước mùa")
    sel = bt_test[bt_test.sigma.eq(sigma)]
    metrics += metric_rows(NAME, f"main: mô phỏng (sigma {sigma}) - trung bình 4 thời điểm", {
        "rps": sel.rps.mean(), "points_mae": sel.points_mae.mean(), "naive_points_mae": sel.naive_points_mae.mean(),
        "coverage_p10_p90": sel.coverage_p10_p90.mean()}, len(sel) * 20)
    model = {"sigma": sigma, "n_sims": N_SIMS}
    w = pd.DataFrame([{"module": NAME, "model": "mô phỏng", "target": "", "feature": "sigma (độ bất định sức mạnh đội)",
                       "coef_standardized": sigma, "coef_raw_unit": sigma, "feature_mean": np.nan, "feature_scale": np.nan}])
    bt = pd.concat([bt_dev.assign(split="dev"), bt_test.assign(split="test")], ignore_index=True)
    return ModuleResult(NAME, model, {"inputs": "lam_h, lam_a của mô hình số bàn 4a cho mọi trận còn lại",
                                      "from_module": "match"},
                        {"sigma": sigma, "sigma_grid": SIGMA_GRID, "rps_dev_by_sigma": by_sigma.to_dict(),
                         "n_sims": N_SIMS, "cut_rounds": CUT_ROUNDS},
                        metrics, w, bt, bt_test, notes=[f"sigma chọn bằng backtest {dev_seasons[0]}-{dev_seasons[-1]}: {sigma}"],
                        extra={"backtest": bt})


# ---------------------------------------------------------------- serve
def remaining_pairs(matches: pd.DataFrame, season: str) -> list[tuple[str, str]]:
    s, teams = season_frame(matches, season)
    done = set(zip(s.home_club_id[s.status.eq("played")], s.away_club_id[s.status.eq("played")]))
    return [p for p in permutations(teams, 2) if p not in done]


def predict(model: dict, match_model: dict, data) -> tuple[pd.DataFrame, pd.DataFrame]:
    season = data.current_season
    m = data.matches
    s, teams = season_frame(m, season)
    base = table_so_far(s[s.status.eq("played")], teams)
    todo = remaining_pairs(m, season)
    if todo:
        ff = pairs.pair_features(m, todo, season)
        lh, la, used_main = expected_goals(match_model, ff)
        idx = {t: i for i, t in enumerate(teams)}
        hi, ai = ff.home_club_id.map(idx).to_numpy(), ff.away_club_id.map(idx).to_numpy()
    else:
        lh = la = hi = ai = np.array([])
        used_main = np.array([], bool)
    pos, pts = simulate(base, hi, ai, lh, la, model["sigma"], model["n_sims"])
    out, probs = summarise(pos, pts, base)
    names = pd.concat([s[["home_club_id", "home_team"]].set_axis(["club_id", "team"], axis=1),
                       s[["away_club_id", "away_team"]].set_axis(["club_id", "team"], axis=1)]).drop_duplicates("club_id")
    out = out.merge(names, on="club_id", how="left")
    out["remaining_matches"] = 38 - out.played
    for c in ["p_title", "p_top4", "p_relegation", "p_most_likely_rank"]:
        out[c] = out[c].round(4)
    out["n_sims"], out["sigma"] = model["n_sims"], model["sigma"]
    out["fixtures_fallback_model"] = int((~used_main).sum())
    out["data_as_of"] = str(pd.to_datetime(s.date[s.status.eq("played")]).max().date())
    out = out.sort_values(["exp_points", "points"], ascending=False).reset_index(drop=True)
    cols = ["team", "club_id", "played", "points", "goal_diff", "remaining_matches", "exp_points", "points_p10",
            "points_p90", "exp_rank", "most_likely_rank", "p_most_likely_rank", "p_title", "p_top4", "p_relegation",
            "n_sims", "sigma", "fixtures_fallback_model", "data_as_of"]
    rp = pd.DataFrame(probs, columns=range(1, len(teams) + 1))
    rp.insert(0, "club_id", base.index)
    rp = rp.melt(id_vars="club_id", var_name="rank", value_name="probability")
    rp = rp.merge(names, on="club_id", how="left")[["team", "club_id", "rank", "probability"]]
    rp["probability"] = rp.probability.round(4)
    return out[cols], rp.sort_values(["team", "rank"]).reset_index(drop=True)
