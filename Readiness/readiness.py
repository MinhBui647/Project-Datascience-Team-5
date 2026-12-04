"""Readiness gate for the system "Đánh giá đội bóng Ngoại hạng Anh có kiểm chứng" (docs/HE_THONG_DANH_GIA_DOI_BONG.md).

One gate, six modules. For every module it decides whether the data is fit, which attributes may be used to train
it, and who has to fix what.

    integrity (BLOCK)   D1-D7  seal, QA, keys, labels, seasons, schema, features recomputed from history
    4a match            hda / goals: pre-registered influence tests I1-I13 (rolling origin, bootstrap CI, Holm)
                        + automatic screening IA of every other pre-match input (Holm-significant -> conditional)
    catalogue           every column of data/clean -> use (dùng ngay / thử trên dev / ... / không dùng), per module
                        (column_catalog.py -> column_catalog.csv, CHON_COT_CHO_MO_HINH.md for TV7)
    1  strength         rest-of-season points: P1-P6 tests (rolling origin by season, bootstrap by team-season)
    2  style            match statistics as style: coverage, measurement breaks, share explained by Elo,
                        season-to-season stability, redundancy, style axes and their stability
    3  schedule         Elo fixture difficulty vs points (partial correlation) + future fixtures available
    4b lineup           player-level data published in data/clean
    5  track            resolved predictions to publish a hit rate
    shared              Elo calibration (E1), source freshness (Q6), drift (S1/S2), regimes (Y7), model feedback (M0-M2, CH)

Reads   data/clean/{matches.csv, features.csv, feature_spec.csv, source_manifest.json, qa_report.json,
                    source_freshness.json, cleaning_log.csv}, config/{data_contract,splits,readiness}.json,
        docs/data_requests.csv, Training_ML_Hethong/models/model_features.json, Training_ML_Hethong/outputs/predictions_history.csv
Writes  readiness/readiness_report.json   verdict + one block per module (status, attributes, evidence, waiting_on)
        readiness/feature_registry.csv    match-level attributes (4a): approved / conditional / rejected + evidence
        readiness/target_registry.csv     attributes of every module, long format (module, target, feature, ...)
        readiness/influence_tests.csv     4a tests     readiness/strength_tests.csv   module-1 tests
        readiness/issues.csv              every problem: owner, notify, modules, evidence, action, done_when
        readiness/ISSUES_<member>.md      one file per member     readiness/READINESS_SUMMARY.md
        readiness/GIAI_THICH_MA.md        glossary of every code  readiness/data_requests_new.csv
        and copies them to data/clean/readiness/ (shipped with the data by upload.py).

Usage:  python readiness.py            (exit code 1 when the verdict is FAIL)
        EPL_DATA_DIR / EPL_READINESS_OUT / EPL_MODEL_FEATURES override the default paths (tests).
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import warnings
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import poisson
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.feature_selection import mutual_info_classif
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, PoissonRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

import column_catalog as cc
import readiness_modules as rm
import readiness_report as rr
from audit import audit_inputs

warnings.filterwarnings("ignore")
HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent                      # Readiness/ sits at the project root
DATA_DIR = Path(os.environ.get("EPL_DATA_DIR", PROJECT / "data" / "clean"))
CONFIG = PROJECT / "config"                # shared contracts: data_contract.json, splits.json
READINESS_CONFIG = HERE / "config" / "readiness.json"   # the gate's own rules (thresholds, tests, owners)
OUT = Path(os.environ.get("EPL_READINESS_OUT", HERE / "reports"))
REQUESTS = PROJECT / "docs" / "data_requests.csv"
MODEL_FEATURES = Path(os.environ.get("EPL_MODEL_FEATURES", PROJECT / "Training_ML_Hethong" / "models" / "model_features.json"))
LABELS = ["H", "D", "A"]
SCHEMA_VERSION = 2


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


PEOPLE = load_json(READINESS_CONFIG)["people"]


# ---------------------------------------------------------------- helpers
def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def rel(path: Path) -> str:
    path = Path(path)
    return (os.path.relpath(path, PROJECT) if path.drive == PROJECT.drive else str(path)).replace("\\", "/")


season_start = rm.season_start
label_season = rm.label_season


def psi(expected: pd.Series, actual: pd.Series, bins: int = 10) -> float:
    """Population Stability Index with quantile bins of `expected`; NaN are ignored."""
    e, a = expected.dropna().astype(float), actual.dropna().astype(float)
    if len(e) < 50 or len(a) < 30 or e.nunique() < 2:
        return np.nan
    edges = np.unique(np.quantile(e, np.linspace(0, 1, bins + 1)))
    if len(edges) < 3:
        return np.nan
    edges[0], edges[-1] = -np.inf, np.inf
    pe = np.clip(np.histogram(e, edges)[0] / len(e), 1e-4, None)
    pa = np.clip(np.histogram(a, edges)[0] / len(a), 1e-4, None)
    return round(float(((pa - pe) * np.log(pa / pe)).sum()), 4)


class ClipPercentile(BaseEstimator, TransformerMixin):
    """Clip each column to the [1, 99] percentiles learnt on the training fold (same as Training_ML_Hethong/train.py)."""

    def fit(self, X, y=None):
        X = np.asarray(X, dtype=float)
        self.lo_, self.hi_ = np.nanpercentile(X, 1, axis=0), np.nanpercentile(X, 99, axis=0)
        return self

    def transform(self, X):
        return np.clip(np.asarray(X, dtype=float), self.lo_, self.hi_)


def prep():
    return [("imp", SimpleImputer(strategy="median")), ("clip", ClipPercentile()), ("sc", StandardScaler())]


# ---------------------------------------------------------------- integrity (BLOCK, every module)
def check_manifest(data_dir: Path, m: pd.DataFrame, f: pd.DataFrame) -> list[dict]:
    """D1: the files we read are exactly the ones TV2 published (SHA256 in source_manifest.json::outputs)."""
    out = []
    man_file = data_dir / "source_manifest.json"
    if not man_file.exists() or "outputs" not in load_json(man_file):
        return [{"code": "D1", "detail": "source_manifest.json không có khối outputs (TV2 chưa chạy contract.py)"}]
    files = load_json(man_file)["outputs"]["files"]
    for name in ["matches.csv", "features.csv", "feature_spec.csv"]:
        if name not in files:
            out.append({"code": "D1", "detail": f"{name} không có trong manifest outputs"})
        elif sha256(data_dir / name) != files[name]["sha256"]:
            out.append({"code": "D1", "detail": f"{name} không khớp SHA256 trong source_manifest.json: dữ liệu bị sửa "
                                                f"sau khi TV2 công bố, hoặc tải thiếu file"})
    if len(m) != len(f):
        out.append({"code": "D1", "detail": f"số dòng matches.csv ({len(m)}) khác features.csv ({len(f)})"})
    return out


def check_qa(data_dir: Path) -> list[dict]:
    """D2: TV2's quality checks passed."""
    qa = load_json(data_dir / "qa_report.json")
    return [{"code": "D2", "detail": f"qa_report.json có kiểm tra trượt: {qa['failed']}"}] if qa.get("failed") else []


def check_audit(m: pd.DataFrame, f: pd.DataFrame):
    """D3 / D4 / D7: independent audit (keys, labels, features recomputed from history)."""
    checks, issues, details = audit_inputs(m, f)
    out = []
    for _, r in checks[checks.status.eq("fail")].iterrows():
        code = "D7" if r.check.startswith("prior_observed_") else (
            "D4" if r.check in {"result_consistent_with_goals", "score_string"} else "D3")
        out.append({"code": code, "detail": f"{r.check}: {r['count']} dòng - {r.detail_vi}"})
    return out, checks, issues, int(checks.check.str.startswith("prior_observed_").sum())


def check_seasons(m: pd.DataFrame, contract: dict) -> tuple[list[dict], list[dict]]:
    """D5: every finished season has 380 matches, except the short seasons declared in data_contract.json."""
    counts = m[m.status.eq("played")].groupby("season").size()
    current = counts.index.max()
    known = set(contract.get("known_short_seasons", []))
    expected = contract.get("season_matches", 380)
    bad = {s: int(n) for s, n in counts.items() if n != expected and s != current and s not in known}
    block = [{"code": "D5", "detail": f"mùa thiếu/thừa trận chưa khai báo: {bad}"}] if bad else []
    info = [{"code": "D5", "severity": "INFO", "detail": f"{s}: {int(counts[s])} trận (đã khai báo thiếu trong data_contract.json)"}
            for s in sorted(known) if s in counts]
    return block, info


def check_schema(f: pd.DataFrame, spec: pd.DataFrame, contract: dict) -> list[dict]:
    """D6: every column of features.csv is described in feature_spec.csv, same schema_version as the contract."""
    out = []
    unknown = sorted(set(f.columns) - set(spec.loc[spec.file.eq("features.csv"), "column"]))
    if unknown:
        out.append({"code": "D6", "detail": f"cột chưa có trong feature_spec.csv: {unknown}"})
    versions = set(spec.schema_version.unique())
    if versions != {contract["schema_version"]}:
        out.append({"code": "D6", "detail": f"schema_version của feature_spec.csv {sorted(versions)} khác "
                                            f"data_contract.json ({contract['schema_version']})"})
    return out


# ---------------------------------------------------------------- 4a: influence tests (rolling origin + bootstrap)
def _poisson_nll(y, lam):
    return -poisson.logpmf(np.asarray(y, int), np.clip(lam, 1e-6, None))


def rolling_losses(data: pd.DataFrame, feats, eval_seasons, cfg) -> pd.DataFrame:
    """Train on every season before s, evaluate on season s; per-match H/D/A log loss and goals NLL."""
    rows = []
    for s in eval_seasons:
        tr, te = data[data.ss < s], data[data.ss == s]
        if len(te) == 0 or len(tr) < cfg["min_train_rows"]:
            continue
        if feats == "PRIOR":
            p = tr.result.value_counts(normalize=True).reindex(LABELS).fillna(1e-6).to_numpy()
            P = np.tile(p, (len(te), 1))
            lh, la = np.full(len(te), tr.home_goals.mean()), np.full(len(te), tr.away_goals.mean())
        else:
            lr = Pipeline(prep() + [("lr", LogisticRegression(C=cfg["lr_C"], max_iter=5000))]).fit(tr[feats], tr.result)
            P = lr.predict_proba(te[feats])[:, [list(lr.classes_).index(k) for k in LABELS]]
            mk = lambda: Pipeline(prep() + [("poi", PoissonRegressor(alpha=cfg["poisson_alpha"], max_iter=3000))])
            lh = mk().fit(tr[feats], tr.home_goals).predict(te[feats])
            la = mk().fit(tr[feats], tr.away_goals).predict(te[feats])
        y = te.result.map({k: i for i, k in enumerate(LABELS)}).to_numpy()
        rows.append(pd.DataFrame({
            "match_id": te.match_id.to_numpy(), "cluster": te.cluster.to_numpy(),
            "ll_hda": -np.log(np.clip(P[np.arange(len(te)), y], 1e-15, 1)),
            "nll_goals": _poisson_nll(te.home_goals, lh) + _poisson_nll(te.away_goals, la)}))
    return pd.concat(rows, ignore_index=True)


def cluster_bootstrap(diff: np.ndarray, clusters: np.ndarray, B: int, seed: int):
    """Paired bootstrap over clusters: Δ mean, 95 % CI, P(Δ >= 0)."""
    frame = pd.DataFrame({"d": diff, "c": clusters}).groupby("c").d.agg(["sum", "size"])
    sums, sizes = frame["sum"].to_numpy(), frame["size"].to_numpy()
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, len(sums), size=(B, len(sums)))
    boots = sums[idx].sum(1) / sizes[idx].sum(1)
    lo, hi = np.percentile(boots, [2.5, 97.5])
    return float(diff.mean()), float(lo), float(hi), float((boots >= 0).mean())


def holm(pvalues: pd.Series) -> pd.Series:
    order = pvalues.sort_values().index
    adj, running = {}, 0.0
    for rank, i in enumerate(order):
        running = max(running, min(1.0, (len(order) - rank) * pvalues[i]))
        adj[i] = running
    return pd.Series(adj).reindex(pvalues.index)


FILTERS = {"xg": ("home_xg_n5", "away_xg_n5"), "fm": ("home_fm_n5", "away_fm_n5")}


def score_influence(played: pd.DataFrame, splits: dict, cfg: dict, cache: dict | None = None) -> pd.DataFrame:
    """Pre-registered nested tests: does adding a group to its base lower out-of-time loss? Train + dev seasons only.
    `cache` keeps the base-model losses so the automatic screening can reuse them."""
    pre_test = played[played.ss < splits["test_from"]]
    eval_seasons = list(range(splits["influence_eval_from"], splits["test_from"]))
    filters = FILTERS
    cache = {} if cache is None else cache
    rows = []
    for t in cfg["influence_tests"]:
        base = cfg["core6"] if t["base"] == "CORE6" else t["base"]
        missing = [c for c in t["add"] + ([] if base == "PRIOR" else base) if c not in played.columns]
        if missing:
            rows.append({"test_id": t["id"], "name": t["name"], "features": ",".join(t["add"]), "note": f"bỏ qua: thiếu cột {missing}"})
            continue
        data = pre_test
        if t.get("filter"):
            h, a = filters[t["filter"]]
            data = pre_test[(pre_test[h] >= 3) & (pre_test[a] >= 3)]
        new = t["add"] if base == "PRIOR" else list(dict.fromkeys(base + t["add"]))
        key = (str(base), t.get("filter"))
        if key not in cache:
            cache[key] = rolling_losses(data, base, eval_seasons, cfg)
        l0, l1 = cache[key], rolling_losses(data, new, eval_seasons, cfg)
        assert (l0.match_id.to_numpy() == l1.match_id.to_numpy()).all()
        row = {"test_id": t["id"], "name": t["name"], "features": ",".join(t["add"]),
               "base": "PRIOR" if base == "PRIOR" else ",".join(base), "filter": t.get("filter") or "",
               "n_matches": len(l0), "eval_seasons": f"{label_season(eval_seasons[0])}-{label_season(eval_seasons[-1])}"}
        for target, col in [("hda", "ll_hda"), ("goals", "nll_goals")]:
            d, lo, hi, p = cluster_bootstrap(l1[col].to_numpy() - l0[col].to_numpy(), l0.cluster.to_numpy(),
                                             cfg["bootstrap_B"], cfg["seed"])
            row.update({f"base_{target}": l0[col].mean(), f"new_{target}": l1[col].mean(), f"delta_{target}": d,
                        f"ci_low_{target}": lo, f"ci_high_{target}": hi, f"p_{target}": p,
                        f"outcome_{target}": "useful" if hi < 0 else ("weak" if d < 0 else "no_gain")})
        rows.append(row)
        print(f"  {t['id']:4s} {len(t['add']):2d} cols  d_logloss H/D/A {row['delta_hda']:+.4f} "
              f"[{row['ci_low_hda']:+.4f}, {row['ci_high_hda']:+.4f}]  d_goals {row['delta_goals']:+.4f} "
              f"[{row['ci_low_goals']:+.4f}, {row['ci_high_goals']:+.4f}]", flush=True)
    res = pd.DataFrame(rows)
    for target in ["hda", "goals"]:
        ok = res[f"p_{target}"].notna() if f"p_{target}" in res else pd.Series(False, index=res.index)
        res.loc[ok, f"p_holm_{target}"] = holm(res.loc[ok, f"p_{target}"])
    res["kind"] = "registered"
    return res


# ---------------------------------------------------------------- 4a: automatic screening (IA)
def screening_groups(metrics: pd.DataFrame, cfg: dict) -> list[dict]:
    """Every pre-match numeric model input that no pre-registered test covers, grouped by its stem
    (home_x + away_x -> x). Columns with too little data are left to Q5. -> [{id, stem, add, filter}]"""
    sc = cfg.get("screening", {})
    if not sc.get("enabled", False):
        return []
    tested = {c for t in cfg["influence_tests"] for c in t["add"]} | set(cfg["core6"])
    cand = metrics[metrics.role.eq("model_input") & metrics.numeric.astype(bool)
                   & metrics.availability.isin(["pre_match", "late"])
                   & metrics.n_valid_trdev.ge(cfg["min_valid_rows"]) & ~metrics.feature.isin(tested)]
    groups: dict[str, dict] = {}
    for r in cand.itertuples():
        stem = r.feature.removeprefix("home_").removeprefix("away_") if r.feature.startswith(("home_", "away_")) \
            else r.feature
        g = groups.setdefault(stem, {"stem": stem, "add": [], "filter": ""})
        g["add"].append(r.feature)
        g["filter"] = g["filter"] or sc.get("source_filters", {}).get(r.source, "")
    return [{"id": f"IA{i + 1}", **g} for i, g in enumerate(groups.values())]


def score_screening(played: pd.DataFrame, splits: dict, cfg: dict, groups: list[dict], cache: dict) -> pd.DataFrame:
    """Same nested test as I1-I13 (base = CORE6), one per group. Not pre-registered, so a group counts as useful only
    when its CI is below 0 AND its Holm-adjusted p (over all screened groups, per target) is below `fwer`."""
    if not groups:
        return pd.DataFrame()
    sc = cfg["screening"]
    base = cfg["core6"] if sc.get("base", "CORE6") == "CORE6" else sc["base"]
    pre_test = played[played.ss < splits["test_from"]]
    eval_seasons = list(range(splits["influence_eval_from"], splits["test_from"]))
    rows = []
    for g in groups:
        data = pre_test
        if g["filter"]:
            h, a = FILTERS[g["filter"]]
            data = pre_test[(pre_test[h] >= 3) & (pre_test[a] >= 3)]
        key = (str(base), g["filter"] or None)
        if key not in cache:
            cache[key] = rolling_losses(data, base, eval_seasons, cfg)
        l0, l1 = cache[key], rolling_losses(data, list(dict.fromkeys(base + g["add"])), eval_seasons, cfg)
        row = {"test_id": g["id"], "name": f"Sàng lọc: {g['stem']}", "features": ",".join(g["add"]),
               "base": ",".join(base), "filter": g["filter"], "n_matches": len(l0),
               "eval_seasons": f"{label_season(eval_seasons[0])}-{label_season(eval_seasons[-1])}"}
        for target, col in [("hda", "ll_hda"), ("goals", "nll_goals")]:
            d, lo, hi, p = cluster_bootstrap(l1[col].to_numpy() - l0[col].to_numpy(), l0.cluster.to_numpy(),
                                             cfg["bootstrap_B"], cfg["seed"])
            row.update({f"base_{target}": l0[col].mean(), f"new_{target}": l1[col].mean(), f"delta_{target}": d,
                        f"ci_low_{target}": lo, f"ci_high_{target}": hi, f"p_{target}": p})
        rows.append(row)
        print(f"  {g['id']:5s} {g['stem'][:24]:24s} d_logloss H/D/A {row['delta_hda']:+.4f} "
              f"[{row['ci_low_hda']:+.4f}, {row['ci_high_hda']:+.4f}]  d_goals {row['delta_goals']:+.4f} "
              f"[{row['ci_low_goals']:+.4f}, {row['ci_high_goals']:+.4f}]", flush=True)
    res = pd.DataFrame(rows)
    for target in ["hda", "goals"]:
        res[f"p_holm_{target}"] = holm(res[f"p_{target}"])
        res[f"outcome_{target}"] = np.where(
            (res[f"ci_high_{target}"] < 0) & (res[f"p_holm_{target}"] < sc["fwer"]), "useful",
            np.where(res[f"delta_{target}"] < 0, "weak", "no_gain"))
    res["kind"] = "screen"
    return res


# ---------------------------------------------------------------- target properties and measurement breaks
def profile_targets(trdev: pd.DataFrame, cfg: dict) -> tuple[dict, list[dict]]:
    hg, ag = trdev.home_goals.astype(int), trdev.away_goals.astype(int)
    lh, la = hg.mean(), ag.mean()
    share = trdev.result.value_counts(normalize=True).reindex(LABELS)
    out = {"n_matches": len(trdev), "label_share": {k: round(float(v), 4) for k, v in share.items()},
           "goals_mean": {"home": round(float(lh), 3), "away": round(float(la), 3)},
           "goals_dispersion": {"home": round(float(hg.var() / lh), 3), "away": round(float(ag.var() / la), 3)},
           "goals_corr": round(float(np.corrcoef(hg, ag)[0, 1]), 4),
           "low_scores_observed_vs_poisson": {
               s: [round(float(((hg == i) & (ag == j)).mean()), 4), round(float(poisson.pmf(i, lh) * poisson.pmf(j, la)), 4)]
               for s, (i, j) in {"0-0": (0, 0), "1-0": (1, 0), "0-1": (0, 1), "1-1": (1, 1)}.items()},
           "share_team_scores_5plus": round(float(((hg >= 5) | (ag >= 5)).mean()), 4),
           "score_grid_max": cfg["score_grid_max"]}
    by_season = trdev.groupby("season").result.apply(lambda r: pd.Series({"n": len(r), "h": (r == "H").sum()})).unstack()
    regimes, warn = [], []
    for s, r in by_season.iterrows():
        others = by_season.drop(index=s)
        p0 = others.h.sum() / others.n.sum()
        z = (r.h / r.n - p0) / np.sqrt(p0 * (1 - p0) / r.n)
        if abs(z) > cfg["regime_z"]:
            regimes.append({"season": s, "home_win": round(float(r.h / r.n), 4), "others": round(float(p0), 4), "z": round(float(z), 2)})
    out["home_win_regimes"] = regimes
    for r in regimes:
        warn.append({"code": "Y7", "detail": f"{r['season']}: đội nhà thắng {r['home_win']:.1%} so với {r['others']:.1%} "
                                             f"các mùa khác (z = {r['z']})"})
    return out, warn


def measurement_breaks(m: pd.DataFrame, spec: pd.DataFrame, cfg: dict) -> list[dict]:
    """S3: persistent jump in a raw match statistic (the source changed its definition)."""
    k = cfg["break_window"]
    cols = spec.loc[spec.file.eq("matches.csv") & spec.timing.eq("post_match"), "column"]
    played = m[m.status.eq("played")]
    out = []
    for col in cols:
        if col not in played or not pd.api.types.is_numeric_dtype(played[col]) or played[col].nunique() <= 2:
            continue
        g = played.groupby("season")[col].agg(["mean", lambda v: v.notna().mean()])
        g.columns = ["mean", "coverage"]
        g = g[g.coverage >= cfg["break_min_coverage"]]
        sd = played[col].std()
        best = None
        for i in range(k, len(g) - k + 1):
            before, after = g["mean"].iloc[i - k:i].mean(), g["mean"].iloc[i:i + k].mean()
            score = abs(after - before) / sd if sd > 0 else 0
            if score >= cfg["break_score"] and (best is None or score > best["score"]):
                best = {"column": col, "season": g.index[i], "before": round(float(before), 2),
                        "after": round(float(after), 2), "score": round(float(score), 3)}
        if best:
            best["base"] = col.removeprefix("home_").removeprefix("away_")
            out.append(best)
    return out


# ---------------------------------------------------------------- 4a: per-feature metrics and decision
def feature_metrics(f, spec, splits, cfg, fresh, breaks) -> pd.DataFrame:
    fs = spec[spec.file.eq("features.csv") & spec.model_input_allowed.astype(bool)].set_index("column")
    played = f[f.status.eq("played")]
    split = np.select([played.ss.between(*splits["train"]), played.ss.between(*splits["dev"]),
                       played.ss >= splits["test_from"]], ["train", "dev", "test"], "unused")
    train, dev, test = (played[split == k] for k in ["train", "dev", "test"])
    trdev = played[np.isin(split, ["train", "dev"])]
    current = played[played.season.eq(played.season.max())]
    train_early = train[train.groupby("season").date.rank(method="first") <= len(current)]
    gd = trdev.home_goals - trdev.away_goals
    y = trdev.result.map({k: i for i, k in enumerate(LABELS)})
    rows = []
    for col, s in fs.iterrows():
        numeric = pd.api.types.is_numeric_dtype(f[col])
        by_season = played.groupby("season")[col].apply(lambda v: v.isna().mean())
        dense = by_season[by_season <= cfg["dense_season_missing"]]
        src = (fresh.get("sources", {}).get(s.source, {}) or {})
        row = {"feature": col, "group": s.group, "source": s.source, "availability": s.timing, "numeric": numeric,
               "role": ("filter" if any(col.endswith(x) for x in cfg["filter_suffixes"]) else
                        "reference" if s.group in cfg["reference_groups"] else "model_input"),
               "n_valid_trdev": int(trdev[col].notna().sum()),
               "missing_train": round(float(train[col].isna().mean()), 4), "missing_dev": round(float(dev[col].isna().mean()), 4),
               "missing_test": round(float(test[col].isna().mean()), 4),
               "missing_current": round(float(current[col].isna().mean()), 4),
               "first_valid_season": s.first_valid_season, "first_dense_season": dense.index.min() if len(dense) else "",
               "source_last_date": src.get("last_match_with_data", ""), "source_stale": bool(src.get("stale", False)),
               "break_season": max([b["season"] for b in breaks if b["base"] in col], default="")}
        if numeric:
            v = trdev[col]
            row["psi_train_dev"] = psi(train[col], dev[col])
            row["psi_train_current"] = psi(train_early[col], current[col])
            ok = v.notna()
            row["spearman_gd"] = round(float(v[ok].corr(gd[ok], method="spearman")), 4) if ok.sum() > 30 else np.nan
            sample = trdev[ok].sample(min(int(ok.sum()), 6000), random_state=cfg["seed"])
            row["mi_hda"] = round(float(mutual_info_classif(sample[[col]], y[sample.index], random_state=cfg["seed"])[0]), 4) \
                if len(sample) > 100 else np.nan
            signs = []
            for _, g in trdev.groupby("season"):
                okg = g[col].notna()
                if okg.sum() >= 100 and g.loc[okg, col].nunique() > 1:
                    signs.append(np.sign(g.loc[okg, col].corr(g.home_goals[okg] - g.away_goals[okg], method="spearman")))
            overall = np.sign(row["spearman_gd"]) if pd.notna(row["spearman_gd"]) and abs(row["spearman_gd"]) >= 0.02 else 0
            row["sign_flip_share"] = round(float(np.mean([x != overall for x in signs])), 3) if signs and overall else np.nan
        rows.append(row)
    return pd.DataFrame(rows)


def redundancy(trdev: pd.DataFrame, reg: pd.DataFrame, cfg: dict) -> dict[str, tuple[str, float]]:
    cols = reg[reg.numeric & reg.role.eq("model_input")].feature.tolist()
    sample = trdev.sample(min(6000, len(trdev)), random_state=cfg["seed"])[cols]
    values = sample.corr(method="spearman").abs().to_numpy(copy=True)
    np.fill_diagonal(values, 0)
    rho = pd.DataFrame(values, index=cols, columns=cols)
    return {c: (rho[c].idxmax(), round(float(rho[c].max()), 3)) for c in cols if rho[c].max() >= cfg["redundancy_rho"]}


def vif(frame: pd.DataFrame) -> pd.Series:
    x = frame.dropna()
    if len(x) < 100 or x.shape[1] < 2:
        return pd.Series(dtype=float)
    return pd.Series(np.diag(np.linalg.pinv(np.corrcoef(x.to_numpy(float), rowvar=False))), index=frame.columns).round(2)


def decide_status(r: dict, test: dict | None, cfg: dict) -> tuple[str, str, list[str], str]:
    """One match-level attribute -> (status, condition, reason_codes, target_scope). Pure function, unit-tested."""
    if r["availability"] not in ("pre_match", "late"):
        return "rejected", "chỉ có sau trận: không được làm đầu vào dự đoán", ["T1"], "none"
    if r["role"] == "reference":
        return "rejected", f"{cfg.get('reference_label', 'mốc tham chiếu bên ngoài')}: chỉ để so sánh độ chính xác", ["T3"], "none"
    if not r["numeric"]:
        return "rejected", "cột chữ (chuỗi W/D/L), đã có dạng số tương ứng", ["Q0"], "none"
    if r["n_valid_trdev"] < cfg["min_valid_rows"]:
        return "rejected", "quá ít dữ liệu", ["Q5"], "none"
    if r["role"] == "filter":
        return "approved", "chỉ dùng để gắn cờ độ tin cậy (Q7), không đưa vào mô hình", ["Q7"], "none"
    if test is None:
        return "rejected", "chưa có kiểm định đóng góp; muốn dùng thì thêm test vào Readiness/config/readiness.json", ["I0"], "none"
    outcomes = {t: test.get(f"outcome_{t}") for t in ("hda", "goals")}
    useful = [t for t, o in outcomes.items() if o == "useful"]
    weak = [t for t, o in outcomes.items() if o == "weak"]
    scope_of = lambda ts: "both" if len(ts) == 2 else (ts[0] if ts else "none")
    reasons, conditions = [test["test_id"]], []
    if test.get("kind") == "screen":
        # automatic screening (IA): not pre-registered -> at most conditional, and 'weak' (no Holm-significant gain)
        # is a rejection, not a 'try on dev'
        reasons = ["IA", test["test_id"]]
        if not useful:
            return "rejected", "sàng lọc tự động: không cải thiện rõ sau hiệu chỉnh Holm", reasons, "none"
        status, scope = "conditional", scope_of(useful)
        conditions.append("sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev")
    elif useful:
        status, scope = "approved", scope_of(useful)
    elif weak:
        status, scope = "conditional", scope_of(weak)
        conditions.append("CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev")
    else:
        return "rejected", "không cải thiện mô hình", reasons, "none"
    if test.get("filter") or r["missing_train"] > cfg["missing_conditional"]:
        status = "conditional"
        conditions.append(f"train_from>={r['first_dense_season'] or r['first_valid_season']}")
        if test.get("filter"):
            conditions.append(f"{test['filter']}_n5>=3")
        reasons.append("Q1")
    elif r["missing_train"] > cfg["missing_ok"]:
        status = "conditional"
        conditions.append("điền trung vị + cờ thiếu")
        reasons.append("Q1")
    for k in ("psi_train_dev", "psi_train_current"):
        if pd.notna(r.get(k)) and r[k] > cfg["psi_conditional"]:
            status = "conditional"
            conditions.append(f"{k}={r[k]} > {cfg['psi_conditional']}: giải thích độ trôi")
            reasons.append("S1")
    if r.get("break_season"):
        status = "conditional"
        conditions.append(f"train_from>={r['break_season']} (nguồn đổi cách đo)")
        reasons.append("S3")
    if r["source_stale"]:
        status = "conditional"
        conditions.append(f"source_fresh({r['source']})")
        reasons.append("Q6")
    return status, "; ".join(conditions), reasons, scope


def build_registry(metrics: pd.DataFrame, tests: pd.DataFrame, redundant: dict, cfg: dict) -> pd.DataFrame:
    test_of = {}
    for _, t in tests.iterrows():
        if pd.notna(t.get("delta_hda")):
            for c in t.features.split(","):
                test_of[c] = t.to_dict()
    rows = []
    for r in metrics.to_dict("records"):
        t = test_of.get(r["feature"])
        status, cond, reasons, scope = decide_status(r, t, cfg)
        g = lambda k: t[k] if t else np.nan
        r.update(status=status, condition=cond, reason_codes=";".join(reasons), target_scope=scope,
                 test_id=t["test_id"] if t else "", delta_ll_hda=g("delta_hda"), ci_low_hda=g("ci_low_hda"),
                 ci_high_hda=g("ci_high_hda"), delta_nll_goals=g("delta_goals"), ci_low_goals=g("ci_low_goals"),
                 ci_high_goals=g("ci_high_goals"), redundant_of=redundant.get(r["feature"], ("", np.nan))[0],
                 redundant_rho=redundant.get(r["feature"], ("", np.nan))[1])
        rows.append(r)
    reg = pd.DataFrame(rows)
    # R1: near copies among approved / conditional inputs -> keep the one tested first (more basic);
    # pre-registered tests come first, then the screening groups in their order
    all_tests = cfg["influence_tests"] + [{"add": str(t.features).split(",")} for _, t in tests.iterrows()
                                          if t.get("kind") == "screen"]
    order = {}
    for i, t in enumerate(all_tests):
        for j, c in enumerate(t["add"]):
            order.setdefault(c, (i, j))
    last = (len(all_tests), 0)
    kept = reg[reg.status.isin(["approved", "conditional"]) & reg.role.eq("model_input")]
    for i, r in kept.sort_values("feature", key=lambda s: s.map(lambda c: order.get(c, last))).iterrows():
        twin = r.redundant_of
        if isinstance(twin, str) and twin in set(kept.feature) and order.get(twin, last) < order.get(r.feature, last) \
                and reg.loc[reg.feature.eq(twin), "status"].iloc[0] in ("approved", "conditional"):
            reg.loc[i, ["status", "condition"]] = ["rejected", f"gần trùng {twin} (|rho| = {r.redundant_rho})"]
            reg.loc[i, "reason_codes"] += ";R1"
    cols = ["feature", "group", "role", "target_scope", "status", "condition", "reason_codes", "availability",
            "test_id", "missing_train", "missing_dev", "missing_test", "missing_current", "first_valid_season",
            "first_dense_season", "psi_train_dev", "psi_train_current", "spearman_gd", "mi_hda", "sign_flip_share",
            "delta_ll_hda", "ci_low_hda", "ci_high_hda", "delta_nll_goals", "ci_low_goals", "ci_high_goals",
            "redundant_of", "redundant_rho", "source", "source_last_date", "n_valid_trdev"]
    return reg[cols]


# ---------------------------------------------------------------- data requests and model feedback
def new_requests(blocking: list[dict], warnings_: list[dict]) -> pd.DataFrame:
    """Draft rows for docs/data_requests.csv; checks that already have an open / accepted request are skipped."""
    tracked = set()
    if REQUESTS.exists():
        dr = pd.read_csv(REQUESTS, encoding="utf-8-sig")
        tracked = set(dr.loc[dr.status.isin(["open", "accepted"]), "check_code"])
    kind = {"D6": "doc_gap", "S3": "rule_change", "E1": "rule_change", "SC1": "feature_request", "L1": "feature_request",
            "L2": "feature_request"}
    action = {"S3": "Xác minh định nghĩa của nguồn; thêm cờ thời kỳ đo hoặc chỉ dùng từ mùa đổi cách đo",
              "E1": "Chọn lại siêu tham số Elo bằng dữ liệu (tối ưu log loss trên train, kiểm tra trên dev)",
              "SC1": "Đưa lịch thi đấu còn lại của mùa vào matches.csv (status = upcoming)",
              "L1": "Đưa dữ liệu ra sân từng cầu thủ vào data/clean/player_matches.csv"}
    owner = {"Q6": "TV1", "L2": "TV1"}
    pick = [("BLOCK", [b for b in blocking if b["code"] not in tracked]),
            ("WARN", [w for w in warnings_ if w["code"] in ("Q6", "S3", "E1", "SC1", "L1", "L2") and w["code"] not in tracked])]
    rows = [{"request_id": "", "type": kind.get(x["code"], "data_bug"), "check_code": x["code"], "severity": sev,
             "columns": "", "n_rows": "", "evidence": x["detail"], "proposed_action": action.get(x["code"], ""),
             "owner": owner.get(x["code"], "TV2"), "status": "open", "response_tv2": "", "fixed_in": ""}
            for sev, items in pick for x in items]
    return pd.DataFrame(rows, columns=["request_id", "type", "check_code", "severity", "columns", "n_rows", "evidence",
                                       "proposed_action", "owner", "status", "response_tv2", "fixed_in"])


def recheck_requests(blocking: list[dict]) -> list[dict]:
    """A request marked 'fixed' whose check still fails is reopened."""
    if not REQUESTS.exists():
        return []
    dr = pd.read_csv(REQUESTS, encoding="utf-8-sig")
    failing = {b["code"] for b in blocking}
    return [{"code": "DR", "detail": f"{r.request_id} đã đánh 'fixed' nhưng {r.check_code} vẫn trượt: mở lại"}
            for r in dr.itertuples() if r.status == "fixed" and r.check_code in failing]


def check_model(reg: pd.DataFrame, features_sha: str, previous: pd.DataFrame | None) -> list[dict]:
    """M0 / M1 / M2 / CH: compare the attributes TV7's trained models use (model_features.json) with the registry."""
    if not MODEL_FEATURES.exists():
        return [{"code": "M0", "severity": "INFO", "detail": f"chưa có {MODEL_FEATURES.name}: TV7 chưa chạy train.py"}]
    mf = load_json(MODEL_FEATURES)
    use = reg[reg.role.eq("model_input") & reg.status.isin(["approved", "conditional"])]
    allowed = {"hda": set(use[use.target_scope.isin(["hda", "both"])].feature),
               "goals": set(use[use.target_scope.isin(["goals", "both"])].feature)}
    out, used = [], set()
    for variant, targets in mf.get("models", {}).items():
        for target, feats in targets.items():
            feats = [c for c in feats if c in set(reg.feature)]        # lam_diff etc. are model outputs, not data
            used |= set(feats)
            bad = [c for c in feats if c not in allowed.get(target, set())]
            if bad:
                out.append({"code": "M1", "detail": f"mô hình {variant}/{target} đang dùng đặc trưng không còn được phép: {bad}"})
    if mf.get("features_sha256") and mf["features_sha256"] != features_sha:
        out.append({"code": "M2", "severity": "INFO",
                    "detail": f"mô hình huấn luyện trên features.csv {mf['features_sha256'][:12]}…, dữ liệu hiện tại "
                              f"{features_sha[:12]}… (có trận mới)"})
    if previous is not None:
        old, new = previous.set_index("feature").status, reg.set_index("feature").status
        changed = [f"{c}: {old[c]} → {new[c]}" for c in sorted(used) if c in old.index and old[c] != new[c]]
        if changed:
            out.append({"code": "CH", "detail": f"đặc trưng mô hình đang dùng đổi trạng thái: {changed}"})
    return out


# ---------------------------------------------------------------- routing
def route(items: list[dict], severity: str, cfg: dict) -> list[dict]:
    """Attach owner, people to notify, affected modules, action and 'done when' from Readiness/config/readiness.json."""
    owners = cfg.get("issue_owners", {})
    out = []
    for x in items:
        o = owners.get(x["code"], {"owner": "TV4", "notify": [], "action": "", "modules": []})
        out.append({"code": x["code"], "severity": x.get("severity", severity), "owner": o["owner"],
                    "notify": ",".join(o.get("notify", [])), "title": o.get("title", ""),
                    "modules": ",".join(x.get("modules", o.get("modules", []))), "detail": x["detail"],
                    "evidence": x.get("evidence", ""), "action": o.get("action", ""), "done_when": o.get("done_when", "")})
    return out


ISSUE_COLUMNS = ["code", "severity", "owner", "notify", "title", "modules", "detail", "evidence", "action", "done_when"]


def consolidate(issues: pd.DataFrame) -> pd.DataFrame:
    """One row per (code, severity, owner): repeated findings of the same check become one item with a list."""
    if issues.empty:
        return issues
    out = []
    for _, g in issues.groupby(["code", "severity", "owner"], sort=False):
        r = g.iloc[0].copy()
        if len(g) > 1:
            r["detail"] = f"{len(g)} mục: " + " · ".join(g.detail.astype(str))
            ev = [e for e in g.evidence.fillna("").astype(str) if e]
            r["evidence"] = " · ".join(dict.fromkeys(ev))
            mods = [m for v in g.modules.fillna("").astype(str) for m in v.split(",") if m]
            r["modules"] = ",".join(dict.fromkeys(mods))
        out.append(r)
    return pd.DataFrame(out, columns=ISSUE_COLUMNS).reset_index(drop=True)


def issues_md(person: str, rep: dict, issues: pd.DataFrame) -> str:
    return rr.issues_md(person, rep, issues, PEOPLE)


def match_module(verdict: str, reg: pd.DataFrame, codes: set) -> dict:
    use = reg[reg.role.eq("model_input")]
    hda = use[use.status.eq("approved") & use.target_scope.isin(["hda", "both"])].feature.tolist()
    goals = use[use.status.eq("approved") & use.target_scope.isin(["goals", "both"])].feature.tolist()
    if verdict == "FAIL" or not hda:
        return {"status": "NOT_READY", "reasons": ["dữ liệu bị chặn" if verdict == "FAIL" else "không có đặc trưng nào được duyệt"],
                "features": {"hda": hda, "goals": goals}}
    reasons = []
    if "U1" in codes:
        reasons.append("không có trận sắp đá: chưa nhận định được vòng tới")
    if codes & {"M0", "M1", "CH"}:
        reasons.append("mô hình cần huấn luyện lại (M0/M1/CH): dự đoán dùng mô hình dự phòng")
    return {"status": "READY_WITH_CONDITIONS" if reasons else "READY", "reasons": reasons,
            "features": {"hda": hda, "goals": goals,
                         "conditional": dict(zip(use[use.status.eq("conditional")].feature,
                                                 use[use.status.eq("conditional")].condition))}}


# ---------------------------------------------------------------- main
def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):          # Windows console (cp1252) cannot print Vietnamese text
        sys.stdout.reconfigure(errors="replace")
    t0 = datetime.now()
    print(f"== Readiness gate (hệ thống Đánh giá đội bóng) | data: {DATA_DIR}", flush=True)
    contract, splits = (load_json(CONFIG / n) for n in ["data_contract.json", "splits.json"])
    cfg = load_json(READINESS_CONFIG)
    m = pd.read_csv(DATA_DIR / "matches.csv", low_memory=False)
    f = pd.read_csv(DATA_DIR / "features.csv", low_memory=False)
    spec = pd.read_csv(DATA_DIR / "feature_spec.csv")
    fresh = load_json(DATA_DIR / "source_freshness.json") if (DATA_DIR / "source_freshness.json").exists() else {}
    manifest = load_json(DATA_DIR / "source_manifest.json") if (DATA_DIR / "source_manifest.json").exists() else {}

    # integrity
    blocking = check_manifest(DATA_DIR, m, f) + check_qa(DATA_DIR) + check_schema(f, spec, contract)
    audit_block, checks, _, n_recomputed = check_audit(m, f)
    season_block, warnings_ = check_seasons(m, contract)
    blocking += audit_block + season_block
    blocking += recheck_requests(blocking)
    print(f"integrity         : {len(blocking)} blocking ({n_recomputed} features recomputed from history)", flush=True)

    f = f.assign(ss=season_start(f.season))
    played = f[f.status.eq("played") & f.result.isin(LABELS)].copy()
    played["cluster"] = played.season + "_" + pd.to_datetime(played.date).dt.isocalendar().week.astype(str)
    trdev = played[played.ss.between(splits["train"][0], splits["dev"][1])]

    # measured values only: cells the pipeline filled in (cleaning_log action = imputed) are not measurements
    measured = m.copy()
    if (DATA_DIR / "cleaning_log.csv").exists():
        log = pd.read_csv(DATA_DIR / "cleaning_log.csv", low_memory=False)
        if "action" in log:
            for col, ids in log[log.action.eq("imputed")].groupby("column").match_id:
                if col in measured:
                    measured.loc[measured.match_id.isin(ids), col] = np.nan
    breaks = measurement_breaks(measured, spec, cfg)
    model_inputs = spec.loc[spec.file.eq("features.csv") & spec.model_input_allowed.astype(bool), "column"]
    for b in breaks:
        hit = [c for c in model_inputs if b["base"] in c]
        warnings_.append({"code": "S3", "detail": f"{b['column']}: trung bình đổi đột ngột từ mùa {b['season']} "
                                                  f"({b['before']} → {b['after']}, điểm {b['score']}); đặc trưng bị ảnh hưởng: {hit}",
                          "evidence": f"trung bình {cfg['break_window']} mùa trước {b['before']}, {cfg['break_window']} mùa sau "
                                      f"{b['after']} (điểm {b['score']} ≥ {cfg['break_score']})"})
    break_of = {b["base"]: b["season"] for b in breaks}

    # 4a match level
    metrics = feature_metrics(f, spec, splits, cfg, fresh, breaks)
    print(f"4a metrics        : {len(metrics)} attributes", flush=True)
    print("4a influence tests (rolling origin, ~1-2 min):", flush=True)
    base_cache: dict = {}
    tests = score_influence(played, splits, cfg, base_cache)
    groups = screening_groups(metrics, cfg)
    print(f"4a automatic screening (IA): {len(groups)} groups of untested pre-match inputs", flush=True)
    screen = score_screening(played, splits, cfg, groups, base_cache)
    targets, y_warn = profile_targets(trdev, cfg)
    warnings_ += y_warn
    reg = build_registry(metrics, pd.concat([tests, screen], ignore_index=True), redundancy(trdev, metrics, cfg), cfg)
    found = reg[reg.reason_codes.fillna("").str.startswith("IA") & reg.status.eq("conditional")]
    if len(found):
        warnings_.append({"code": "IA", "severity": "INFO",
                          "detail": f"{len(found)} đầu vào chưa đăng ký có ích rõ (Holm): "
                                    + ", ".join(f"{r.feature} ({r.target_scope})" for r in found.itertuples()),
                          "evidence": "readiness/screening_tests.csv"})

    # other modules
    current_season = m[m.status.eq("played")].season.max()
    tm = rm.team_matches(measured, f, cfg["style"]["candidates"])
    print("1  strength tests (rest-of-season points):", flush=True)
    sf = rm.strength_frame(tm, cfg["strength"]["cutoffs"], current_season)
    st_tests = rm.strength_tests(sf, splits, cfg)
    st_reg = rm.strength_registry(st_tests, cfg, fresh, break_of)
    st_mod = rm.strength_module(st_reg)
    sty_reg, axes = rm.style_checks(tm, cfg, current_season, break_of)
    sty_mod = rm.style_module(sty_reg, axes, cfg["style"])
    print(f"2  style          : {sty_mod['status']} ({len(sty_mod['features'])} chỉ số, độ ổn định trục {axes.get('stability')})")
    sch_mod, sch_issues = rm.schedule_checks(tm, m, f, splits, cfg)
    print(f"3  schedule       : {sch_mod['status']} {sch_mod.get('evidence', {})}")
    elo_ev, elo_issues = rm.elo_calibration(trdev, cfg)
    print(f"   elo calibration: max gap {elo_ev['max_gap']}")
    lin_mod, lin_issues = rm.lineup_checks(DATA_DIR, PROJECT, cfg)
    trk_mod, trk_issues = rm.track_checks(PROJECT, m, cfg)
    warnings_ += sch_issues + elo_issues + lin_issues + trk_issues

    # shared warnings from the 4a registry
    for name, s in (fresh.get("sources") or {}).items():
        if s.get("stale"):
            hit = reg[reg.source.eq(name) & reg.status.isin(["approved", "conditional"])].feature.tolist()
            hit_st = st_reg[st_reg.source.eq(name) & st_reg.status.ne("rejected")].feature.tolist()
            if s.get("disabled"):          # switched off on purpose (data_contract.json::disabled_sources)
                warnings_.append({"code": "Q8", "severity": "INFO",
                                  "detail": f"nguồn {name} đã ngừng (dữ liệu cuối {s['last_match_with_data']}): {s.get('note', '')} "
                                            f"Đặc trưng chỉ dùng cho dữ liệu lịch sử: {hit + hit_st}",
                                  "evidence": "config/data_contract.json::disabled_sources"})
                continue
            warnings_.append({"code": "Q6", "detail": f"nguồn {name} cũ: dữ liệu cuối {s['last_match_with_data']}, trễ "
                                                      f"{s['lag_days']} ngày; đặc trưng bị ảnh hưởng: {hit + hit_st}",
                              "evidence": f"source_freshness.json: lag_days = {s['lag_days']} > {fresh.get('max_lag_days', 7)}"})
    for _, r in reg[reg.status.isin(["approved", "conditional"]) & reg.role.eq("model_input")].iterrows():
        for k in ("psi_train_dev", "psi_train_current"):
            if pd.notna(r[k]) and cfg["psi_warn"] < r[k] <= cfg["psi_conditional"]:
                warnings_.append({"code": "S1", "detail": f"{r.feature}: {k} = {r[k]}"})
        if pd.notna(r.sign_flip_share) and r.sign_flip_share > cfg["sign_flip_share_warn"]:
            warnings_.append({"code": "S2", "detail": f"{r.feature}: đổi dấu Spearman ở {r.sign_flip_share:.0%} số mùa"})
    short = ((trdev.home_window_n5 < 5) | (trdev.away_window_n5 < 5)).mean()
    if short > cfg["short_window_share_warn"]:
        warnings_.append({"code": "Q7", "detail": f"{short:.1%} trận train+dev có cửa sổ phong độ < 5 trận"})
    approved_inputs = reg[reg.status.eq("approved") & reg.role.eq("model_input")].feature.tolist()
    v = vif(trdev[approved_inputs]) if approved_inputs else pd.Series(dtype=float)
    for c, val in v[v > cfg["vif_warn"]].items():
        warnings_.append({"code": "R2", "detail": f"{c}: VIF = {val}"})
    if REQUESTS.exists():
        dr = pd.read_csv(REQUESTS, encoding="utf-8-sig")
        still = dr[dr.status.isin(["open", "accepted"])]
        if len(still):
            warnings_.append({"code": "DR", "detail": f"{len(still)} yêu cầu dữ liệu chưa xong: {still.request_id.tolist()}"})
    n_up = int(m.status.eq("upcoming").sum())
    if n_up == 0:
        warnings_.append({"code": "U1", "detail": "features.csv không có trận sắp đá: chưa dự đoán được vòng tới"})
    if st_mod["status"] == "NOT_READY":
        warnings_.append({"code": "P1", "detail": "; ".join(st_mod["reasons"])})
    if sty_mod["status"] == "NOT_READY":
        warnings_.append({"code": "ST1", "detail": "; ".join(sty_mod["reasons"])})

    OUT.mkdir(parents=True, exist_ok=True)
    prev_file = OUT / "feature_registry.csv"
    previous = pd.read_csv(prev_file) if prev_file.exists() else None
    features_sha = sha256(DATA_DIR / "features.csv")
    warnings_ += check_model(reg, features_sha, previous)

    verdict = "FAIL" if blocking else "PASS"
    codes = {w["code"] for w in warnings_}
    modules = {"strength": st_mod, "style": sty_mod, "schedule": sch_mod,
               "match": match_module(verdict, reg, codes), "lineup": lin_mod, "track": trk_mod}
    if blocking:
        for mo in modules.values():
            mo["status"], mo["reasons"] = "NOT_READY", ["dữ liệu bị chặn ở lớp toàn vẹn"] + mo.get("reasons", [])
    for key, mo in modules.items():
        meta = cfg["modules"][key]
        mo.update(name=meta["name"], question=meta["question"], builder=meta["builder"])
        if mo["status"] == "NOT_READY":
            warnings_.append({"code": "W1", "detail": f"{meta['name']}: {'; '.join(mo['reasons'])}", "modules": [key]})
        elif mo["status"] == "READY_WITH_CONDITIONS":
            warnings_.append({"code": "W2", "severity": "INFO", "detail": f"{meta['name']}: {'; '.join(mo['reasons'])}",
                              "modules": [key]})

    # declared short seasons are context, not work for anybody
    warnings_ = [w for w in warnings_ if not (w["code"] == "D5" and w.get("severity") == "INFO")]
    issues = consolidate(pd.DataFrame(route(blocking, "BLOCK", cfg) + route(warnings_, "WARN", cfg), columns=ISSUE_COLUMNS))
    if not blocking and issues.severity.eq("WARN").any():
        verdict = "PASS_WITH_WARNINGS"
    for key, mo in modules.items():      # who is this module waiting for (owners of BLOCK / WARN issues touching it)
        touch = issues[issues.severity.isin(["BLOCK", "WARN"]) & ~issues.code.isin(["W1"]) &
                       issues.modules.str.split(",").apply(lambda v: key in v or "all" in v)]
        mo["waiting_on"] = sorted(set(touch.owner))
        mo["issue_codes"] = sorted(set(touch.code))

    use = reg[reg.role.eq("model_input")]
    pick = lambda st, scopes: use[use.status.eq(st) & use.target_scope.isin(scopes)].feature.tolist()
    rep = {
        "schema_version": SCHEMA_VERSION,
        "created_at": datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds"),
        "verdict": verdict,
        "inputs": {
            "data_dir": rel(DATA_DIR), "hf_revision": manifest.get("hf_revision", ""),
            "data_schema_version": int(contract["schema_version"]), "features_sha256": features_sha,
            "matches_sha256": sha256(DATA_DIR / "matches.csv"), "feature_spec_sha256": sha256(DATA_DIR / "feature_spec.csv"),
            "data_contract_sha256": sha256(CONFIG / "data_contract.json"), "splits_config_sha256": sha256(CONFIG / "splits.json"),
            "readiness_config_sha256": sha256(READINESS_CONFIG),
            "n_matches": len(m), "latest_played_match": str(pd.to_datetime(m[m.status.eq("played")].date).max().date())},
        "splits": {"train": f"{label_season(splits['train'][0])}-{label_season(splits['train'][1])}",
                   "dev": f"{label_season(splits['dev'][0])}-{label_season(splits['dev'][1])}",
                   "test_from": label_season(splits["test_from"])},
        "splits_config": splits,
        "modules": modules,
        "blocking": blocking, "warnings": warnings_, "issues": issues.to_dict("records"),
        "issues_by_owner": {p: {s: int(n) for s, n in g.severity.value_counts().items()} for p, g in issues.groupby("owner")},
        "upcoming_matches": n_up, "targets": targets, "elo_calibration": elo_ev, "style_axes": axes,
        "config_used": {"schedule_home_adv": cfg["schedule"]["home_adv_elo"]},
        "feature_sets": {"hda_core": pick("approved", ["hda", "both"]), "goals_core": pick("approved", ["goals", "both"]),
                         "conditional": dict(zip(use[use.status.eq("conditional")].feature, use[use.status.eq("conditional")].condition)),
                         "filters": reg[reg.role.eq("filter")].feature.tolist(),
                         "reference": reg[reg.role.eq("reference")].feature.tolist(),
                         "strength": st_mod.get("features", []), "style": sty_mod.get("features", [])},
        "registry": "feature_registry.csv", "target_registry": "target_registry.csv",
        "influence_tests": "influence_tests.csv", "strength_tests": "strength_tests.csv",
        "screening_tests": "screening_tests.csv", "column_catalog": "column_catalog.csv",
        "n_tests": int(tests.delta_hda.notna().sum()), "n_screened_groups": len(screen),
        "screened_useful": found.feature.tolist(),
    }

    # outputs
    target_reg = pd.concat([
        reg.assign(module="match", target=reg.target_scope)[["module", "target", "feature", "status", "condition", "reason_codes"]],
        st_reg[["module", "target", "feature", "status", "condition", "reason_codes"]],
        sty_reg[["module", "target", "feature", "status", "condition", "reason_codes"]]], ignore_index=True)
    target_reg = target_reg.merge(pd.concat([st_reg, sty_reg], ignore_index=True).drop(
        columns=["status", "condition", "reason_codes", "target"]), on=["module", "feature"], how="left")
    reg.to_csv(prev_file, index=False, encoding="utf-8-sig")
    target_reg.to_csv(OUT / "target_registry.csv", index=False, encoding="utf-8-sig")
    tests.to_csv(OUT / "influence_tests.csv", index=False, encoding="utf-8-sig")
    screen.to_csv(OUT / "screening_tests.csv", index=False, encoding="utf-8-sig")
    st_tests.to_csv(OUT / "strength_tests.csv", index=False, encoding="utf-8-sig")
    catalog = cc.build_catalog(spec, reg, st_reg, sty_reg, modules, cfg)
    catalog.to_csv(OUT / "column_catalog.csv", index=False, encoding="utf-8-sig")
    (OUT / "CHON_COT_CHO_MO_HINH.md").write_text(cc.catalog_md(catalog, reg, st_reg, sty_reg, rep), encoding="utf-8")
    issues.to_csv(OUT / "issues.csv", index=False, encoding="utf-8-sig")
    (OUT / "readiness_report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    new_requests(blocking, warnings_).to_csv(OUT / "data_requests_new.csv", index=False, encoding="utf-8-sig")
    (OUT / "READINESS_SUMMARY.md").write_text(rr.summary_md(rep, reg, tests, st_tests, previous, PEOPLE), encoding="utf-8")
    (OUT / "GIAI_THICH_MA.md").write_text(rr.glossary_md(cfg), encoding="utf-8")
    rep["_extra_sections"] = {"TV7": rr.tv7_sections(rep, reg, st_reg, sty_reg), "TV6": rr.tv6_sections(rep),
                              "TV4": rr.tv4_sections(reg, sty_reg), "TV1": rr.tv1_sections(fresh)}
    for person in PEOPLE:
        (OUT / f"ISSUES_{person}.md").write_text(rr.issues_md(person, rep, issues, PEOPLE), encoding="utf-8")
    for old in ["GIAI_THICH.md", "ISSUES_TV3.md", "ISSUES_TV5.md"]:          # files of the previous gate version
        (OUT / old).unlink(missing_ok=True)
    publish = DATA_DIR / "readiness"
    publish.mkdir(exist_ok=True)
    for name in ["readiness_report.json", "feature_registry.csv", "target_registry.csv", "influence_tests.csv",
                 "screening_tests.csv", "column_catalog.csv", "CHON_COT_CHO_MO_HINH.md",
                 "strength_tests.csv", "issues.csv", "READINESS_SUMMARY.md", "GIAI_THICH_MA.md",
                 *[f"ISSUES_{p}.md" for p in PEOPLE]]:
        shutil.copy2(OUT / name, publish / name)

    print(f"verdict           : {verdict} ({len(blocking)} blocking, {int(issues.severity.eq('WARN').sum())} warnings)")
    for key, mo in modules.items():
        print(f"  {mo['name']:26s}: {mo['status']:22s} chờ: {', '.join(mo['waiting_on']) or '-'}")
    for person, g in issues.groupby("owner"):
        print(f"  issues for {person}  : {g.severity.value_counts().to_dict()} -> readiness/ISSUES_{person}.md")
    print(f"hda_core          : {rep['feature_sets']['hda_core']}")
    print(f"goals_core        : {rep['feature_sets']['goals_core']}")
    print(f"strength          : {st_mod.get('features')}")
    print(f"style             : {sty_mod.get('features')}")
    print(f"written           : {OUT} (+ copy in {publish}) in {(datetime.now() - t0).seconds} s")
    return 1 if verdict == "FAIL" else 0


if __name__ == "__main__":
    sys.exit(main())
