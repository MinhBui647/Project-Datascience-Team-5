"""Module 4b. Đội hình dự kiến - will this player start the next match?

Unit: one squad player x one club match (data/clean/player_matches.csv, Fantasy Premier League). Target: starts (0/1);
rows where FPL did not record starts (2022/23 GW 1-15) are not learnt from, but their minutes still feed the history.
Inputs, all from the player's EARLIER matches of the same season (+ his previous season), never the match itself:
  started the previous match, start rate over 3 / 5 / all previous matches, minutes per 90 over 5, matches so far,
  days since he last played, previous-season start rate, position, home / away.
Logistic regression (C chosen on dev log loss); split by season: train 2022/23, dev 2023/24, test from test_from.
Accuracy in the words of the web: "x / 11 starters right" (top 11 probabilities per club-match) against the baseline
"same XI as the previous match", and the precision of "chắc chắn đá chính" (threshold chosen on dev).
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, roc_auc_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from common import ModuleResult, linear_weights, metric_rows, season_start

NAME = "lineup"
POSITIONS = ["GK", "DEF", "MID", "FWD"]
FEATS = ["prev_start", "start_rate3", "start_rate5", "start_rate_season", "min90_rate5", "n_prev",
         "days_since_played", "prev_season_start_rate", "was_home"] + [f"pos_{p}" for p in POSITIONS]
C_GRID = [0.01, 0.1, 1.0, 10.0]
SURE_GRID = [0.80, 0.85, 0.90, 0.95]
SURE_PRECISION = 0.90
DAYS_CAP = 60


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
    d["was_home"] = d.was_home.astype(str).str.lower().eq("true").astype(int)
    for p in POSITIONS:
        d[f"pos_{p}"] = d.position.eq(p).astype(int)
    return d


def _pipe(C):
    from sklearn.impute import SimpleImputer
    return Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler()),
                     ("lr", LogisticRegression(C=C, max_iter=2000))])


def xi_scores(d: pd.DataFrame, p: np.ndarray) -> dict:
    """Per club-match with 11 recorded starters: how many of the 11 highest probabilities really started."""
    d = d.assign(p=p)
    clean = d.groupby(["match_id", "club_id"]).starts.transform("sum").eq(11)
    d = d[clean]
    d["rank"] = d.groupby(["match_id", "club_id"]).p.rank(ascending=False, method="first")
    model_hits = d[d["rank"] <= 11].groupby(["match_id", "club_id"]).starts.sum()
    base_hits = d[d.prev_start.eq(1)].groupby(["match_id", "club_id"]).starts.sum() \
        .reindex(model_hits.index, fill_value=0)
    return {"xi_correct_of_11": float(model_hits.mean()), "baseline_prev_xi_correct_of_11": float(base_hits.mean()),
            "club_matches": int(len(model_hits))}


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


def injury_evaluation(pipe, d: pd.DataFrame, av: pd.DataFrame | None, season: str) -> tuple[float, list[dict], pd.DataFrame]:
    """Running season, played matches: calibrate the Doubtful factor on the first half of its gameweeks, then measure
    on the second half whether the absence list improves the predicted XI."""
    cur = d[d.season.eq(season) & d.starts.notna()].copy()
    if av is None or cur.empty:
        return 0.5, [], pd.DataFrame()
    cur["p_start"] = pipe.predict_proba(cur[FEATS])[:, 1]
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


def train(data, gate, cfg) -> ModuleResult:
    d = build_features(data.players)
    lab = d[d.starts.notna()]
    tr, dev = lab[lab.ss == lab.ss.min()], lab[lab.ss == lab.ss.min() + 1]
    test = lab[lab.ss >= max(gate.splits["test_from"], lab.ss.min() + 2)]
    res = {C: log_loss(dev.starts, _pipe(C).fit(tr[FEATS], tr.starts).predict_proba(dev[FEATS])[:, 1]) for C in C_GRID}
    C = min(res, key=res.get)
    p_dev = _pipe(C).fit(tr[FEATS], tr.starts).predict_proba(dev[FEATS])[:, 1]
    sure = sure_table(p_dev, dev.starts.to_numpy())
    ok = sure[sure.precision >= SURE_PRECISION]
    threshold = float(ok.threshold.min()) if len(ok) else SURE_GRID[-1]
    print(f"  [4b] đội hình: train {tr.season.iloc[0]} ({len(tr)} dòng) | dev {dev.season.iloc[0]} | test "
          f"{sorted(test.season.unique())} ({len(test)} dòng); C={C}; ngưỡng 'chắc chắn' {threshold}")

    trdev = pd.concat([tr, dev])
    pipe = _pipe(C).fit(trdev[FEATS], trdev.starts)
    p = pipe.predict_proba(test[FEATS])[:, 1]
    y = test.starts.to_numpy()
    xi = xi_scores(test, p)
    k = p >= threshold
    sure_per_club = float(pd.Series(k).groupby([test.match_id.values, test.club_id.values]).sum().mean())
    vals = {"log_loss": log_loss(y, p), "auc": roc_auc_score(y, p), "accuracy_at_0.5": float(((p >= 0.5) == y).mean()),
            **{k_: v for k_, v in xi.items() if k_ != "club_matches"},
            "sure_threshold": threshold, "sure_precision": float(y[k].mean()) if k.any() else np.nan,
            "sure_per_club_match": sure_per_club}
    metrics = metric_rows(NAME, "logistic (lịch sử ra sân)", vals, len(test), f"{xi['club_matches']} lượt đội × trận")
    base_rate = float(trdev.starts.mean())
    metrics += metric_rows(NAME, "baseline tỉ lệ đá chính chung", {
        "log_loss": log_loss(y, np.full(len(y), base_rate)), "auc": 0.5}, len(test))
    tp = test[["season", "date", "match_id", "club_id", "element", "name", "position", "starts", "minutes"]].copy()
    tp["p_start"] = p.round(4)

    av = data.extra.get("availability")
    factor, inj_rows, _ = injury_evaluation(pipe, d, av, data.current_season)
    metrics += inj_rows
    if inj_rows:
        print(f"       dữ liệu chấn thương: hệ số Doubtful {factor:.2f}; đúng / 11 "
              f"{inj_rows[0]['value']:.2f} -> {inj_rows[1]['value']:.2f} (nửa sau mùa {data.current_season})")

    prod = _pipe(C).fit(lab[FEATS], lab.starts)
    model = {"pipe": prod, "features": FEATS, "C": C, "sure_threshold": threshold, "rows": len(lab),
             "trained_until": str(lab.date.max().date()), "doubtful_factor": factor}
    training = d[["season", "date", "match_id", "club_id", "element", "name", "position", "starts", "minutes"] + FEATS]
    return ModuleResult(NAME, model, {"inputs": FEATS, "target": "starts", "data_columns_from_gate":
                                      gate.module_features(NAME)},
                        {"C": C, "dev_log_loss_by_C": res, "sure_threshold": threshold,
                         "sure_precision_target": SURE_PRECISION, "doubtful_factor": factor},
                        metrics, linear_weights(prod, FEATS, NAME, "logistic (production)", "starts"),
                        training, tp, extra={"sure_table_dev": sure})


def predict(model: dict, data) -> pd.DataFrame:
    """Next match of every club: the squad of its latest match, ranked by the probability to start."""
    pm, m = data.players.copy(), data.matches
    cur = pm[pm.season.eq(data.current_season)]
    if cur.empty:
        return pd.DataFrame()
    up = m[m.status.eq("upcoming")].sort_values(["date", "kickoff_time"])
    nxt = pd.concat([up.assign(club_id=up.home_club_id, opp=up.away_team, was_home=True, team=up.home_team),
                     up.assign(club_id=up.away_club_id, opp=up.home_team, was_home=False, team=up.away_team)]) \
        .sort_values("date").drop_duplicates("club_id")
    last = cur.sort_values("date").groupby("club_id").match_id.last()
    squad = cur[cur.match_id.eq(cur.club_id.map(last))]        # each club: its own latest match only
    future = squad.merge(nxt[["club_id", "match_id", "date", "opp", "was_home", "team"]], on="club_id",
                         suffixes=("_old", ""))
    future = future.assign(starts=np.nan, minutes=np.nan, fixture=-1)[pm.columns.tolist() + ["opp"]]
    d = build_features(pd.concat([pm, future.drop(columns="opp")], ignore_index=True))
    rows = d[d.fixture.eq(-1)].copy()
    rows["p_start"] = model["pipe"].predict_proba(rows[model["features"]])[:, 1]
    av = data.extra.get("availability")
    rows = apply_availability(rows, None if av is None else av[av.bucket.eq("upcoming")],
                              model.get("doubtful_factor", 0.5))
    rows["p_start"] = rows.p_start.round(3)
    rows = rows.merge(nxt[["club_id", "opp"]], on="club_id", how="left")      # 'team' = club name of the match
    rows["rank_in_club"] = rows.groupby("club_id").p_start.rank(ascending=False, method="first").astype(int)
    rows["status"] = np.select([rows.availability.isin(["chấn thương", "treo giò"]),
                                rows.p_start >= model["sure_threshold"], rows.rank_in_club <= 11],
                               ["vắng mặt (" + rows.availability + ")", "chắc chắn đá chính",
                                "dự kiến đá chính (bỏ ngỏ)"], "dự bị / ít khả năng")
    cols = ["match_id", "date", "club_id", "team", "opp", "element", "name", "position", "p_start", "rank_in_club",
            "status", "availability", "start_rate5", "days_since_played"]
    return rows[cols].sort_values(["date", "club_id", "rank_in_club"])
