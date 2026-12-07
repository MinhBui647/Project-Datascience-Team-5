"""Module 4b. Đội hình dự kiến - will this player start the next match?

Unit: one squad player x one club match (data/clean/player_matches.csv, Fantasy Premier League). Target: starts (0/1);
rows where FPL did not record starts (2022/23 GW 1-15) are not learnt from, but their minutes still feed the history.
Inputs, all from the player's EARLIER matches of the same season (+ his previous season), never the match itself:
  started the previous match, start rate over 3 / 5 / all previous matches, minutes per 90 over 5, matches so far,
  days since he last played, previous-season start rate, position, home / away
  (+ "bối cảnh" candidates: rank of the player among the squad of his position by those rates, squad size of the
  position, days since the club's previous match).
Model family and inputs chosen on dev log loss among logistic regression (C grid) and gradient boosting, with and
without the context inputs; split by season: train 2022/23, dev 2023/24, test from test_from.
Accuracy in the words of the web: "x / 11 starters right" (1 goalkeeper + the 10 most likely outfield players per
club-match) against the baseline "same XI as the previous match", and the precision of "chắc chắn đá chính"
(threshold chosen on dev; no "chắc chắn" label at all when no threshold reaches the target on dev).
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, roc_auc_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from common import SEED, ModuleResult, linear_weights, metric_rows, season_start

NAME = "lineup"
POSITIONS = ["GK", "DEF", "MID", "FWD"]
FEATS = ["prev_start", "start_rate3", "start_rate5", "start_rate_season", "min90_rate5", "n_prev",
         "days_since_played", "prev_season_start_rate", "was_home"] + [f"pos_{p}" for p in POSITIONS]
CONTEXT = ["pos_rank5", "pos_rank_season", "pos_rank_prev", "n_pos", "club_rest_days"]
C_GRID = [0.01, 0.1, 1.0, 10.0]
HGB_PARAMS = dict(max_iter=300, learning_rate=0.05, max_depth=4, min_samples_leaf=100, l2_regularization=1.0)
SURE_GRID = [0.80, 0.85, 0.90, 0.95]
SURE_PRECISION = 0.90
DAYS_CAP = 60
CLUB_REST_CAP = 14


def build_features(pm: pd.DataFrame) -> pd.DataFrame:
    """History features per row from the same player's earlier rows (shift(1): the row itself is never used)."""
    d = pm.copy()
    d["date"] = pd.to_datetime(d.date)
    d = d.sort_values(["season", "element", "date"]).reset_index(drop=True)
    d["ss"] = season_start(d.season)
    st = d.starts.astype(float)
    g = d.assign(st=st, m90=d.minutes.astype(float) / 90).groupby(["season", "element"], sort=False)
    prev = lambda col, w: g[col].transform(lambda x: x.shift(1).rolling(w, min_periods=1).mean())
    d["prev_start"] = g.st.shift(1)
    d["start_rate3"], d["start_rate5"] = prev("st", 3), prev("st", 5)
    d["start_rate_season"] = g.st.transform(lambda x: x.shift(1).expanding().mean())
    d["min90_rate5"] = prev("m90", 5)
    d["n_prev"] = g.cumcount()
    played_on = d.date.where(d.minutes.fillna(0) > 0)
    last_played = played_on.groupby([d.season, d.element]).transform(lambda x: x.shift(1).ffill())
    d["days_since_played"] = (d.date - last_played).dt.days.clip(upper=DAYS_CAP).fillna(DAYS_CAP)
    # previous season's start rate of the same player (FPL ids change every season: match on the name)
    rate = d.groupby(["ss", "name"]).starts.mean().rename("prev_season_start_rate").reset_index()
    rate["ss"] += 1
    d = d.merge(rate, on=["ss", "name"], how="left")
    # True / "True" / 1 / "1" all mean home (a CSV round trip may change the type; 1 must not silently become 0)
    d["was_home"] = d.was_home.astype(str).str.strip().str.lower().isin(["true", "1", "1.0"]).astype(int)
    for p in POSITIONS:
        d[f"pos_{p}"] = d.position.eq(p).astype(int)
    return add_context(d)


def add_context(d: pd.DataFrame) -> pd.DataFrame:
    """Context of the player inside his squad for this match, from pre-match inputs only: rank among the squad players
    of the same position by start rate over 5 / the season / the previous match (1 = most), number of squad players of
    that position, and days since the club's previous match (rotation after a short rest)."""
    if "club_id" not in d or "match_id" not in d:
        return d.assign(**{c: np.nan for c in CONTEXT})
    g = d.groupby(["match_id", "club_id", "position"])
    d["pos_rank5"] = g.start_rate5.rank(ascending=False, method="average")
    d["pos_rank_season"] = g.start_rate_season.rank(ascending=False, method="average")
    d["pos_rank_prev"] = g.prev_start.rank(ascending=False, method="average")
    d["n_pos"] = g.position.transform("size")
    cm = d.drop_duplicates(["club_id", "match_id"])[["club_id", "match_id", "date"]].sort_values(["club_id", "date"])
    cm["club_rest_days"] = cm.groupby("club_id").date.diff().dt.days.clip(upper=CLUB_REST_CAP)
    return d.merge(cm[["club_id", "match_id", "club_rest_days"]], on=["club_id", "match_id"], how="left")


class FillEmpty(BaseEstimator, TransformerMixin):
    """Columns with no value at all in the training rows (e.g. previous-season start rate when the training season is
    the first one with data) become 0 instead of crashing the model or being silently dropped (SimpleImputer)."""

    def fit(self, X, y=None):
        self.empty_ = np.isnan(np.asarray(X, dtype=float)).all(axis=0)
        return self

    def transform(self, X):
        X = np.array(X, dtype=float)
        X[:, self.empty_] = 0.0
        return X


def _pipe(C):
    return Pipeline([("imp", SimpleImputer(strategy="median", keep_empty_features=True)), ("sc", StandardScaler()),
                     ("lr", LogisticRegression(C=C, max_iter=2000))])


def _hgb():
    """Gradient boosting: missing values handled natively (a missing rate means 'no earlier match')."""
    return Pipeline([("fill", FillEmpty()), ("hgb", HistGradientBoostingClassifier(random_state=SEED, **HGB_PARAMS))])


def candidates() -> list[tuple[str, str, object, list[str]]]:
    """(label, family, maker, inputs) compared on dev log loss."""
    out = []
    for feats, tag in ((FEATS, ""), (FEATS + CONTEXT, " + bối cảnh")):
        out += [(f"logistic C={C}{tag}", "logistic", (lambda C=C: _pipe(C)), feats) for C in C_GRID]
        out.append((f"gradient boosting{tag}", "hgb", _hgb, feats))
    return out


def xi_mask(d: pd.DataFrame, p, keys=("match_id", "club_id")) -> np.ndarray:
    """Predicted XI per club-match: the most likely goalkeeper + the 10 most likely outfield players (11 outfield
    players when the squad has no goalkeeper). Without a position column: the 11 highest probabilities."""
    d = d.assign(_p=np.asarray(p, float))
    grp = [d[k] for k in keys]
    if "position" not in d:
        return d.groupby(grp)._p.rank(ascending=False, method="first").le(11).to_numpy()
    gk = d.position.eq("GK")
    r_gk = d[gk].groupby([x[gk] for x in grp])._p.rank(ascending=False, method="first").reindex(d.index)
    r_out = d[~gk].groupby([x[~gk] for x in grp])._p.rank(ascending=False, method="first").reindex(d.index)
    has_gk = gk.groupby(grp).transform("any")
    return ((gk & r_gk.le(1)) | (~gk & r_out.le(np.where(has_gk, 10, 11)))).to_numpy()


def xi_scores(d: pd.DataFrame, p: np.ndarray) -> dict:
    """Per club-match with 11 recorded starters: how many of the predicted XI (xi_mask) really started."""
    d = d.assign(p=p)
    clean = d.groupby(["match_id", "club_id"]).starts.transform("sum").eq(11)
    d = d[clean]
    model_hits = d[xi_mask(d, d.p)].groupby(["match_id", "club_id"]).starts.sum()
    plain = d.groupby(["match_id", "club_id"]).p.rank(ascending=False, method="first").le(11)
    plain_hits = d[plain].groupby(["match_id", "club_id"]).starts.sum()
    base_hits = d[d.prev_start.eq(1)].groupby(["match_id", "club_id"]).starts.sum() \
        .reindex(model_hits.index, fill_value=0)
    return {"xi_correct_of_11": float(model_hits.mean()), "xi_correct_of_11_top11_no_gk_rule": float(plain_hits.mean()),
            "baseline_prev_xi_correct_of_11": float(base_hits.mean()), "club_matches": int(len(model_hits))}


def sure_table(p, y) -> pd.DataFrame:
    rows = []
    for t in SURE_GRID:
        k = p >= t
        rows.append({"threshold": t, "n": int(k.sum()), "precision": float(y[k].mean()) if k.any() else np.nan})
    return pd.DataFrame(rows)


def apply_availability(rows: pd.DataFrame, av: pd.DataFrame | None, doubtful_factor: float) -> pd.DataFrame:
    """Out -> probability 0 (unavailable); Doubtful -> probability x doubtful_factor. rows need match_id, element."""
    rows = rows.copy()
    rows["availability"] = "ok"
    if av is None or av.empty:
        return rows
    a = av.dropna(subset=["element"]).drop_duplicates(["match_id", "element"]).set_index(["match_id", "element"])
    key = pd.MultiIndex.from_arrays([rows.match_id, rows.element.astype("Int64")])
    status = pd.Series(a.status.reindex(key).values, index=rows.index)
    reason = pd.Series(a.reason_category.reindex(key).values, index=rows.index)
    out, doubt = status.eq("Out"), status.eq("Doubtful")
    rows.loc[out, "p_start"] = 0.0
    rows.loc[doubt, "p_start"] = rows.loc[doubt, "p_start"] * doubtful_factor
    rows.loc[out, "availability"] = np.where(reason[out].eq("suspended"), "treo giò", "chấn thương")
    rows.loc[doubt, "availability"] = "bỏ ngỏ"
    return rows


def injury_evaluation(pipe, d: pd.DataFrame, av: pd.DataFrame | None, season: str,
                      feats: list[str] = FEATS) -> tuple[float, list[dict], pd.DataFrame]:
    """Running season, played matches: calibrate the Doubtful factor on the first half of its gameweeks, then measure
    on the second half whether the absence list improves the predicted XI."""
    cur = d[d.season.eq(season) & d.starts.notna()].copy()
    if av is None or cur.empty:
        return 0.5, [], pd.DataFrame()
    cur["p_start"] = pipe.predict_proba(cur[feats])[:, 1]
    cut = cur["round"].median()
    calib, evalset = cur[cur["round"] <= cut], cur[cur["round"] > cut]
    played_av = av[av.bucket.eq("played")]
    tagged = apply_availability(calib, played_av, 1.0)
    dbt = tagged[tagged.availability.eq("bỏ ngỏ")]
    factor = float(np.clip(dbt.starts.mean() / max(dbt.p_start.mean(), 1e-6), 0, 1)) if len(dbt) else 0.5
    before = xi_scores(evalset, evalset.p_start.to_numpy())
    adj = apply_availability(evalset, played_av, factor)
    after = xi_scores(evalset, adj.p_start.to_numpy())
    out = adj[adj.availability.isin(["chấn thương", "treo giò"])]
    rows = metric_rows(NAME, "không dùng dữ liệu chấn thương", {"xi_correct_of_11": before["xi_correct_of_11"]},
                       len(evalset), f"{season}, vòng > {cut:.0f}")
    rows += metric_rows(NAME, "có dữ liệu chấn thương (Out = 0, Doubtful × hệ số)", {
        "xi_correct_of_11": after["xi_correct_of_11"], "doubtful_factor": factor,
        "out_players_who_did_not_start": float(1 - out.starts.mean()) if len(out) else np.nan,
        "doubtful_start_rate_calibration": float(dbt.starts.mean()) if len(dbt) else np.nan},
        len(evalset), f"{season}, hệ số đo trên vòng ≤ {cut:.0f}")
    adj["season_half"] = "evaluation"
    return factor, rows, adj


def importance_weights(pipe, feats: list[str], X: pd.DataFrame, y, label: str) -> pd.DataFrame:
    """Readable weights for a non-linear model: permutation importance on dev (rise of the log loss when the input is
    shuffled), same columns as common.linear_weights."""
    imp = permutation_importance(pipe, X[feats], y, scoring="neg_log_loss", n_repeats=3, random_state=SEED)
    return pd.DataFrame({"module": NAME, "model": label, "target": "starts", "feature": feats,
                         "coef_standardized": imp.importances_mean, "coef_raw_unit": np.nan,
                         "feature_mean": np.nan, "feature_scale": imp.importances_std})


def train(data, gate, cfg) -> ModuleResult:
    d = build_features(data.players)
    lab = d[d.starts.notna()]
    tr, dev = lab[lab.ss == lab.ss.min()], lab[lab.ss == lab.ss.min() + 1]
    test = lab[lab.ss >= max(gate.splits["test_from"], lab.ss.min() + 2)]

    # model family + inputs + C on dev log loss
    trials, fitted = [], {}
    for label, family, make, feats in candidates():
        pipe = make().fit(tr[feats], tr.starts)
        p_ = pipe.predict_proba(dev[feats])[:, 1]
        trials.append({"candidate": label, "family": family, "n_inputs": len(feats), "dev_log_loss": log_loss(dev.starts, p_),
                       "dev_xi_correct_of_11": xi_scores(dev, p_)["xi_correct_of_11"]})
        fitted[label] = (family, make, feats, pipe, p_)
    trials = pd.DataFrame(trials).sort_values("dev_log_loss").reset_index(drop=True)
    best = trials.candidate.iloc[0]
    family, make, feats, dev_pipe, p_dev = fitted[best]
    C = float(best.split("C=")[1].split()[0]) if family == "logistic" else None
    sure = sure_table(p_dev, dev.starts.to_numpy())
    ok = sure[sure.precision >= SURE_PRECISION]
    threshold = float(ok.threshold.min()) if len(ok) else float("inf")      # never 'chắc chắn' if no level is right
    print(f"  [4b] đội hình: train {tr.season.iloc[0]} ({len(tr)} dòng) | dev {dev.season.iloc[0]} | test "
          f"{sorted(test.season.unique())} ({len(test)} dòng)")
    print("       dev log loss: " + ", ".join(f"{r.candidate} {r.dev_log_loss:.4f}" for r in trials.itertuples()))
    print(f"       chọn: {best}; ngưỡng 'chắc chắn' {threshold}")

    trdev = pd.concat([tr, dev])
    pipe = make().fit(trdev[feats], trdev.starts)
    p = pipe.predict_proba(test[feats])[:, 1]
    y = test.starts.to_numpy()
    xi = xi_scores(test, p)
    k = p >= threshold
    sure_per_club = float(pd.Series(k).groupby([test.match_id.values, test.club_id.values]).sum().mean())
    vals = {"log_loss": log_loss(y, p), "auc": roc_auc_score(y, p), "accuracy_at_0.5": float(((p >= 0.5) == y).mean()),
            **{k_: v for k_, v in xi.items() if k_ != "club_matches"},
            "sure_threshold": threshold if np.isfinite(threshold) else np.nan,
            "sure_precision": float(y[k].mean()) if k.any() else np.nan,
            "sure_per_club_match": sure_per_club}
    metrics = metric_rows(NAME, f"main: {best}", vals, len(test), f"{xi['club_matches']} lượt đội × trận")
    # the previous model of this module (logistic on the history inputs, C chosen on dev) for comparison
    if family != "logistic" or feats != FEATS:
        prev = trials[(trials.family == "logistic") & (trials.n_inputs == len(FEATS))].iloc[0].candidate
        pp = fitted[prev][1]().fit(trdev[FEATS], trdev.starts).predict_proba(test[FEATS])[:, 1]
        xp = xi_scores(test, pp)
        metrics += metric_rows(NAME, f"so sánh: {prev} (mô hình trước đây)", {
            "log_loss": log_loss(y, pp), "auc": roc_auc_score(y, pp), "xi_correct_of_11": xp["xi_correct_of_11"],
            "xi_correct_of_11_top11_no_gk_rule": xp["xi_correct_of_11_top11_no_gk_rule"],
            "sure_precision": float(y[pp >= threshold].mean()) if (pp >= threshold).any() else np.nan}, len(test))
    base_rate = float(trdev.starts.mean())
    metrics += metric_rows(NAME, "baseline tỉ lệ đá chính chung", {
        "log_loss": log_loss(y, np.full(len(y), base_rate)), "auc": 0.5}, len(test))
    tp = test[["season", "date", "match_id", "club_id", "element", "name", "position", "starts", "minutes"]].copy()
    tp["p_start"] = p.round(4)

    av = data.extra.get("availability")
    factor, inj_rows, _ = injury_evaluation(pipe, d, av, data.current_season, feats)
    metrics += inj_rows
    if inj_rows:
        print(f"       dữ liệu chấn thương: hệ số Doubtful {factor:.2f}; đúng / 11 "
              f"{inj_rows[0]['value']:.2f} -> {inj_rows[1]['value']:.2f} (nửa sau mùa {data.current_season})")

    prod = make().fit(lab[feats], lab.starts)
    model = {"pipe": prod, "features": feats, "family": family, "candidate": best, "C": C,
             "sure_threshold": threshold, "rows": len(lab), "trained_until": str(lab.date.max().date()),
             "doubtful_factor": factor}
    if family == "logistic":
        weights = linear_weights(prod, feats, NAME, "logistic (production)", "starts")
    else:
        weights = importance_weights(dev_pipe, feats, dev, dev.starts,
                                     "gradient boosting: permutation importance trên dev (log loss tăng khi xáo trộn)")
    training = d[["season", "date", "match_id", "club_id", "element", "name", "position", "starts", "minutes"]
                 + list(dict.fromkeys(FEATS + CONTEXT))]
    return ModuleResult(NAME, model, {"inputs": feats, "family": family, "target": "starts",
                                      "data_columns_from_gate": gate.module_features(NAME)},
                        {"candidate": best, "C": C, "dev_log_loss_by_candidate": dict(zip(trials.candidate, trials.dev_log_loss)),
                         "sure_threshold": threshold if np.isfinite(threshold) else None,
                         "sure_precision_target": SURE_PRECISION, "doubtful_factor": factor,
                         "hgb_params": HGB_PARAMS if family == "hgb" else None},
                        metrics, weights, training, tp, extra={"sure_table_dev": sure, "candidates_dev": trials})


def predict(model: dict, data) -> pd.DataFrame:
    """Next match of every club: the squad of its latest match, ranked by the probability to start."""
    if data.players is None:
        return pd.DataFrame()
    pm, m = data.players.copy(), data.matches
    cur = pm[pm.season.eq(data.current_season)]
    if cur.empty:
        return pd.DataFrame()
    up = m[m.status.eq("upcoming")].sort_values(["date", "kickoff_time"])
    if up.empty:
        return pd.DataFrame()
    nxt = pd.concat([up.assign(club_id=up.home_club_id, opp=up.away_team, was_home=True, team=up.home_team),
                     up.assign(club_id=up.away_club_id, opp=up.home_team, was_home=False, team=up.away_team)]) \
        .sort_values("date").drop_duplicates("club_id")
    last = cur.sort_values("date").groupby("club_id").match_id.last()
    squad = cur[cur.match_id.eq(cur.club_id.map(last))]        # each club: its own latest match only
    future = squad.merge(nxt[["club_id", "match_id", "date", "opp", "was_home", "team"]], on="club_id",
                         suffixes=("_old", ""))
    if future.empty:
        return pd.DataFrame()
    future = future.assign(starts=np.nan, minutes=np.nan, fixture=-1)[pm.columns.tolist() + ["opp"]]
    d = build_features(pd.concat([pm, future.drop(columns="opp")], ignore_index=True))
    rows = d[d.fixture.eq(-1)].copy()
    if rows.empty:
        return pd.DataFrame()
    rows["p_start"] = model["pipe"].predict_proba(rows[model["features"]])[:, 1]
    av = data.extra.get("availability")
    rows = apply_availability(rows, None if av is None else av[av.bucket.eq("upcoming")],
                              model.get("doubtful_factor", 0.5))
    rows["p_start"] = rows.p_start.round(3)
    rows = rows.merge(nxt[["club_id", "opp"]], on="club_id", how="left")      # 'team' = club name of the match
    # predicted XI (1 goalkeeper + 10 outfield players) gets ranks 1-11, then everybody else, each by p_start
    rows["_xi"] = xi_mask(rows, rows.p_start, keys=("club_id",))
    rows = rows.sort_values(["club_id", "_xi", "p_start"], ascending=[True, False, False])
    rows["rank_in_club"] = rows.groupby("club_id").cumcount() + 1
    rows = rows.drop(columns="_xi")
    rows["status"] = np.select([rows.availability.isin(["chấn thương", "treo giò"]),
                                rows.p_start >= model["sure_threshold"], rows.rank_in_club <= 11],
                               ["vắng mặt (" + rows.availability + ")", "chắc chắn đá chính",
                                "dự kiến đá chính (bỏ ngỏ)"], "dự bị / ít khả năng")
    cols = ["match_id", "date", "club_id", "team", "opp", "element", "name", "position", "p_start", "rank_in_club",
            "status", "availability", "start_rate5", "days_since_played"]
    return rows[cols].sort_values(["date", "club_id", "rank_in_club"])
