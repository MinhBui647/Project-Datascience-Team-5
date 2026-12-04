"""Module 4a. Nhận định trận - H/D/A probabilities, score, and a selective "X sẽ không thua" conclusion.

Model family = Training ML/train.py (notebook model M3):
  Poisson regressions for home / away goals -> lam_h, lam_a (out-of-fold) -> Dixon-Coles rho -> score matrix;
  multinomial logistic regression on the H/D/A attributes + lam_diff.
The H/D/A probabilities served come from `source`: the logistic layer, the score matrix ("poisson") or their average,
chosen by ROLLING-ORIGIN over the seasons ROLLING_FROM .. last dev season (each season predicted by a model trained on
the seasons before it, same scheme as the readiness gate). A fixed two-season dev window was not representative
(home advantage of 2022/23-2023/24 = the old era), so every choice that matters for the web is made on 8 seasons:
  * goals attributes: approved + conditional ones added greedily while the rolling Poisson NLL drops;
  * probability source;
  * the "X sẽ không thua" threshold and the historical hit rates shown next to every prediction (reliability).
The logistic attributes (few, cheap to judge) and C are still chosen on the fixed dev window.
'fallback' = Elo + football-data form (served when a main attribute is missing or its source is stale).
Selective layer (module 4 in docs/HE_THONG_DANH_GIA_DOI_BONG.md): the favourite "sẽ không thua" is concluded only when
the model's confidence max(P(H), P(A)) reaches a threshold chosen on dev (precision target), else "trận khó đoán".
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.optimize import minimize_scalar
from scipy.stats import poisson
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, PoissonRegressor
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from common import LABELS, ModuleResult, label_season, linear_weights, metric_rows

NAME = "match"
MAX_GOALS = 10
C_GRID = [0.01, 0.03, 0.1, 0.3, 1.0]
ALPHAS = [0.01, 0.1, 1.0]
GREEDY_MIN_GAIN = 0.0005
THRESHOLDS = [0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75]
PRECISION_TARGET = 0.85         # "không thua" conclusions must be right this often on dev
STRONG_TARGET = 0.90            # ... and the "độ chắc cao" level this often
MIN_COVERAGE = 0.05
FALLBACK_LR = ["elo_diff", "diff_points5", "diff_goals_for5", "diff_goals_against5"]
FALLBACK_POI = ["elo_diff", "home_goals_for5", "home_goals_against5", "away_goals_for5", "away_goals_against5"]
TRAIN_STARTS = [2000, 2004, 2008, 2012, 2016]
ROLLING_FROM = 2016             # first season predicted in the rolling-origin selection (8 seasons up to the dev end)
SOURCES = ["logistic", "poisson", "avg"]
RELIABILITY_BINS = [0.0, 0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 1.0]
OWN_WEIGHTS = [1.0, 0.75, 0.5, 0.25, 0.0]   # weight of the main model in the blend with the own-model (1 = no blend)
DRAW_MARGINS = [0.0, 0.05, 0.08, 0.10, 0.12, 0.15, 0.20]
DRAW_ACC_TOLERANCE = 0.01       # the "Hòa" label may cost at most 1 accuracy point on the rolling dev
BOOTSTRAP_B = 2000


# ---------------------------------------------------------------- model pieces (same as Training ML)
class ClipPercentile(BaseEstimator, TransformerMixin):
    def fit(self, X, y=None):
        X = np.asarray(X, dtype=float)
        self.lo_, self.hi_ = np.nanpercentile(X, 1, axis=0), np.nanpercentile(X, 99, axis=0)
        return self

    def transform(self, X):
        return np.clip(np.asarray(X, dtype=float), self.lo_, self.hi_)


def prep():
    return [("imp", SimpleImputer(strategy="median")), ("clip", ClipPercentile()), ("sc", StandardScaler())]


def fit_poisson(d, feats, alpha):
    mk = lambda: Pipeline(prep() + [("poi", PoissonRegressor(alpha=alpha, max_iter=3000))])
    return mk().fit(d[feats], d.home_goals), mk().fit(d[feats], d.away_goals)


def oof_lams(d, feats, alpha):
    lh, la = np.full(len(d), np.nan), np.full(len(d), np.nan)
    groups = d.ss.to_numpy()
    for tr, va in GroupKFold(n_splits=min(5, len(np.unique(groups)))).split(d, groups=groups):
        mh, ma = fit_poisson(d.iloc[tr], feats, alpha)
        lh[va], la[va] = mh.predict(d.iloc[va][feats]), ma.predict(d.iloc[va][feats])
    return lh, la


def score_matrix(lh, la, rho=0.0):
    lh, la = np.asarray(lh, float), np.asarray(la, float)
    g = np.arange(MAX_GOALS + 1)
    M = poisson.pmf(g[None, :, None], lh[:, None, None]) * poisson.pmf(g[None, None, :], la[:, None, None])
    if rho:
        M[:, 0, 0] *= 1 - lh * la * rho
        M[:, 0, 1] *= 1 + lh * rho
        M[:, 1, 0] *= 1 + la * rho
        M[:, 1, 1] *= 1 - rho
    M = np.clip(M, 1e-12, None)
    return M / M.sum(axis=(1, 2), keepdims=True)


_I, _J = np.meshgrid(np.arange(MAX_GOALS + 1), np.arange(MAX_GOALS + 1), indexing="ij")
REGION = {"H": _I > _J, "D": _I == _J, "A": _I < _J}


def fit_rho(lh, la, hg, ag):
    hg, ag = np.clip(np.asarray(hg, int), 0, MAX_GOALS), np.clip(np.asarray(ag, int), 0, MAX_GOALS)
    nll = lambda r: -np.log(score_matrix(lh, la, r)[np.arange(len(hg)), hg, ag]).sum()
    return float(minimize_scalar(nll, bounds=(-0.25, 0.25), method="bounded").x)


def onehot(y):
    return np.stack([(np.asarray(y) == k) for k in LABELS], axis=1).astype(float)


def scores(P, y) -> dict:
    Y = onehot(y)
    c = np.cumsum(P, 1)[:, :2] - np.cumsum(Y, 1)[:, :2]
    return {"log_loss": float(-np.log(np.clip((P * Y).sum(1), 1e-15, 1)).mean()),
            "rps": float((c ** 2).sum(1).mean() / 2), "brier": float(((P - Y) ** 2).sum(1).mean()),
            "accuracy": float((np.array(LABELS)[P.argmax(1)] == np.asarray(y)).mean())}


def poisson_nll(models, d, feats) -> float:
    lh, la = models[0].predict(d[feats]), models[1].predict(d[feats])
    return float(-(poisson.logpmf(d.home_goals, lh) + poisson.logpmf(d.away_goals, la)).mean())


class Variant:
    """Poisson (lam_h, lam_a) + Dixon-Coles rho + LR on lr_feats + lam_diff; H/D/A from `source`."""

    def __init__(self, lr_feats, poi_feats, C, alpha, source="logistic"):
        self.lr_feats, self.poi_feats, self.C, self.alpha, self.source = lr_feats, poi_feats, C, alpha, source

    def fit(self, tr):
        tr = tr.copy()
        tr["lam_h"], tr["lam_a"] = oof_lams(tr, self.poi_feats, self.alpha)
        tr["lam_diff"] = tr.lam_h - tr.lam_a
        self.poisson = fit_poisson(tr, self.poi_feats, self.alpha)
        self.rho = fit_rho(tr.lam_h, tr.lam_a, tr.home_goals, tr.away_goals)
        self.lr = Pipeline(prep() + [("lr", LogisticRegression(C=self.C, max_iter=5000))])
        self.lr.fit(tr[self.lr_feats + ["lam_diff"]], tr.result)
        return self

    def predict_all(self, d):
        """-> ({source: P[H, D, A]}, score matrix, lam_h, lam_a)"""
        lh, la = self.poisson[0].predict(d[self.poi_feats]), self.poisson[1].predict(d[self.poi_feats])
        X = d[self.lr_feats].assign(lam_diff=lh - la)
        P_lr = self.lr.predict_proba(X)[:, [list(self.lr.classes_).index(k) for k in LABELS]]
        M = score_matrix(lh, la, self.rho)
        P_m = matrix_hda(M)
        return {"logistic": P_lr, "poisson": P_m, "avg": (P_lr + P_m) / 2}, M, lh, la

    def predict(self, d):
        """-> (P[H, D, A] of self.source, score matrix, lam_h, lam_a)"""
        P, M, lh, la = self.predict_all(d)
        return P[getattr(self, "source", "logistic")], M, lh, la


def matrix_hda(M) -> np.ndarray:
    return np.stack([(M * REGION[k]).sum((1, 2)) for k in LABELS], axis=1)


def rolling_folds(played: pd.DataFrame, first: int, last: int) -> list[tuple[pd.DataFrame, pd.DataFrame]]:
    """(train = every season before s, validation = season s) for s = first .. last."""
    return [(played[played.ss < s], played[played.ss == s]) for s in range(first, last + 1) if (played.ss == s).any()]


def rolling_nll(folds, feats, alpha) -> float:
    n = sum(len(v) for _, v in folds)
    return sum(poisson_nll(fit_poisson(t, feats, alpha), v, feats) * len(v) for t, v in folds) / n


def rolling_predictions(folds, lr_feats, poi_feats, C, alpha) -> tuple[dict, pd.DataFrame]:
    """Out-of-sample H/D/A of every source for every rolling season."""
    out, rows = {k: [] for k in SOURCES}, []
    for t, v in folds:
        P, _, _, _ = Variant(lr_feats, poi_feats, C, alpha).fit(t).predict_all(v)
        for k in SOURCES:
            out[k].append(P[k])
        rows.append(v[["match_id", "ss", "result"]])
    return {k: np.vstack(x) for k, x in out.items()}, pd.concat(rows, ignore_index=True)


def week_ci(diff: np.ndarray, dates, b: int = BOOTSTRAP_B, seed: int = 42) -> tuple[float, float]:
    """95% CI of mean(diff), resampling calendar weeks (matches of one week are not independent)."""
    g = pd.Series(diff).groupby(pd.to_datetime(pd.Series(dates)).dt.to_period("W").astype(str).to_numpy())
    s, n = g.sum().to_numpy(), g.size().to_numpy()
    idx = np.random.default_rng(seed).integers(0, len(s), size=(b, len(s)))
    boot = s[idx].sum(1) / n[idx].sum(1)
    return float(np.percentile(boot, 2.5)), float(np.percentile(boot, 97.5))


def row_loss(P, y) -> np.ndarray:
    return -np.log(np.clip((P * onehot(y)).sum(1), 1e-15, 1))


def blend_predict(model: dict, name: str, d: pd.DataFrame):
    """Serving prediction of `name` ('main' / 'fallback'); the main model is blended with the own-model
    (inputs that exist only from some season on, e.g. shots on target) when train.py adopted it and the row has them."""
    P, M, lh, la = model[name].predict(d)
    own, w = model.get("own"), model.get("own_weight", 1.0)
    if name != "main" or own is None or w >= 1:
        return P, M, lh, la
    ok = d[own.poi_feats].notna().all(1).to_numpy()
    if ok.any():
        P2, M2, lh2, la2 = own.predict(d[ok])
        P, M, lh, la = P.copy(), M.copy(), np.array(lh, float), np.array(la, float)
        P[ok], M[ok] = w * P[ok] + (1 - w) * P2, w * M[ok] + (1 - w) * M2
        lh[ok], la[ok] = w * lh[ok] + (1 - w) * lh2, w * la[ok] + (1 - w) * la2
    return P, M, lh, la


def reliability_table(P: np.ndarray, y) -> pd.DataFrame:
    """Out-of-sample hit rates of the favourite by confidence bin: what the web shows next to a prediction."""
    side, conf = favourite(P)
    y = np.asarray(y)
    won = np.where(side == "H", y == "H", y == "A")
    not_lost = np.where(side == "H", y != "A", y != "H")
    b = np.clip(np.digitize(conf, RELIABILITY_BINS) - 1, 0, len(RELIABILITY_BINS) - 2)
    rows = []
    for i in range(len(RELIABILITY_BINS) - 1):
        k = b == i
        rows.append({"conf_low": RELIABILITY_BINS[i], "conf_high": RELIABILITY_BINS[i + 1], "n": int(k.sum()),
                     "mean_confidence": float(conf[k].mean()) if k.any() else np.nan,
                     "fav_win_rate": float(won[k].mean()) if k.any() else np.nan,
                     "fav_not_lose_rate": float(not_lost[k].mean()) if k.any() else np.nan})
    return pd.DataFrame(rows)


def reliability_of(conf: np.ndarray, table: pd.DataFrame | None) -> pd.DataFrame:
    if table is None or table.empty:
        return pd.DataFrame({"hist_fav_win_rate": np.nan, "hist_fav_not_lose_rate": np.nan, "hist_n": 0},
                            index=range(len(conf)))
    b = np.clip(np.digitize(conf, RELIABILITY_BINS) - 1, 0, len(RELIABILITY_BINS) - 2)
    t = table.reset_index(drop=True)
    return pd.DataFrame({"hist_fav_win_rate": t.fav_win_rate.to_numpy()[b].round(3),
                         "hist_fav_not_lose_rate": t.fav_not_lose_rate.to_numpy()[b].round(3),
                         "hist_n": t.n.to_numpy()[b]})


def tune(tr, dev, lr_feats, poi_feats, alpha=None):
    """alpha by dev Poisson NLL (unless given), then C by dev log loss."""
    best_a = alpha if alpha is not None else min(
        ALPHAS, key=lambda a: poisson_nll(fit_poisson(tr, poi_feats, a), dev, poi_feats))
    res = {C: scores(Variant(lr_feats, poi_feats, C, best_a).fit(tr).predict(dev)[0], dev.result)["log_loss"]
           for C in C_GRID}
    best_c = min(res, key=res.get)
    return best_c, best_a, res[best_c]


def greedy(base, candidates, loss) -> tuple[list[str], list[dict]]:
    """Forward selection: add the candidate that lowers the dev loss most, while the gain >= GREEDY_MIN_GAIN."""
    chosen, log, best = list(base), [], loss(base)
    left = list(candidates)
    while left:
        trial = {c: loss(chosen + [c]) for c in left}
        c, v = min(trial.items(), key=lambda kv: kv[1])
        log += [{"feature": k, "dev_loss_with": v2, "dev_loss_before": best, "kept": False} for k, v2 in trial.items()]
        if best - v < GREEDY_MIN_GAIN:
            break
        log[-len(trial) + list(trial).index(c)]["kept"] = True
        chosen.append(c)
        left.remove(c)
        best = v
    return chosen, log


# ---------------------------------------------------------------- explanation of one prediction
def factor_group(name: str) -> str:
    """Inputs are explained by GROUP: the form inputs overlap (5-match goals, venue form, points), so a single one
    can carry a sign that only makes sense together with the others; the sum of a group is meaningful."""
    if "elo" in name:
        return "sức mạnh Elo"
    if "position" in name:
        return "thứ hạng hiện tại"
    if name.startswith("h2h_"):
        return "thành tích đối đầu"
    if name == "league_home_adv380":
        return "lợi thế sân nhà của giai đoạn"
    if name.endswith("_pg") or name.startswith("diff_ppg"):
        return "hiệu suất cả mùa"
    if name.endswith("5"):
        return "phong độ 5 trận gần nhất"
    return name


def explain(v: Variant, d: pd.DataFrame, home_team, away_team, k: int = 3) -> list[str]:
    """Top-k input groups by their exact share of log(lam_h / lam_a) in the Poisson goals models, relative to an
    average match (standardised inputs = 0). '+28% bàn kỳ vọng cho X' = this group alone multiplies X's expected-goal
    ratio by 1.28. The Elo group also shows the Elo gap."""
    ph, pa = v.poisson
    X = d[v.poi_feats]

    def contrib(pipe):
        return pipe[:-1].transform(X) * pipe[-1].coef_[None, :]

    net = pd.DataFrame(contrib(ph) - contrib(pa), columns=v.poi_feats)     # effect on log(lam_h) - log(lam_a)
    grouped = net.T.groupby([factor_group(c) for c in v.poi_feats], sort=False).sum().T
    gap = d["elo_diff"].to_numpy() if "elo_diff" in d else np.full(len(d), np.nan)
    out = []
    for i, (h, a) in enumerate(zip(home_team, away_team)):
        row = grouped.iloc[i]
        parts = []
        for g in row.abs().sort_values(ascending=False).index[:k]:
            x = row[g]
            if abs(x) < 0.02:                                   # < 2%: not worth showing
                continue
            extra = f" (chênh Elo {gap[i]:+.0f})" if g == "sức mạnh Elo" and np.isfinite(gap[i]) else ""
            parts.append(f"{g}{extra}: +{np.expm1(abs(x)):.0%} bàn kỳ vọng cho {h if x > 0 else a}")
        out.append("; ".join(parts) or "không có yếu tố nổi bật: hai đội ngang nhau trên mọi đầu vào")
    return out


# ---------------------------------------------------------------- selective conclusions
def favourite(P):
    """-> (favourite side 'H'/'A', confidence = its win probability)"""
    home = P[:, 0] >= P[:, 2]
    return np.where(home, "H", "A"), np.where(home, P[:, 0], P[:, 2])


def selective_table(P, y) -> pd.DataFrame:
    side, conf = favourite(P)
    not_lost = np.where(side == "H", np.asarray(y) != "A", np.asarray(y) != "H")
    rows = []
    for t in THRESHOLDS:
        k = conf >= t
        rows.append({"threshold": t, "n_concluded": int(k.sum()), "coverage": float(k.mean()),
                     "precision_not_lose": float(not_lost[k].mean()) if k.any() else np.nan})
    return pd.DataFrame(rows)


def pick_threshold(table: pd.DataFrame, target: float = PRECISION_TARGET) -> float:
    """Lowest threshold whose conclusions are right >= target on dev. None reaches it -> inf: the level is never shown
    (before: the highest threshold was used anyway, i.e. a conclusion below its promised precision)."""
    ok = table[(table.precision_not_lose >= target) & (table.coverage >= MIN_COVERAGE)]
    return float(ok.threshold.min()) if len(ok) else float("inf")


def conclusion_level(conf, threshold: float, strong: float | None) -> np.ndarray:
    """'cao' (right >= STRONG_TARGET on the rolling dev), 'vừa' (>= PRECISION_TARGET), '' (no conclusion)."""
    conf = np.asarray(conf)
    strong = strong if strong is not None else np.inf
    return np.where(conf >= strong, "cao", np.where(conf >= threshold, "vừa", ""))


def conclusion(P, home_team, away_team, threshold):
    side, conf = favourite(P)
    return [f"{h if s == 'H' else a} sẽ không thua" if c >= threshold else "Trận cân bằng, khó đoán"
            for s, c, h, a in zip(side, conf, home_team, away_team)], conf


def result_label(P, draw_margin: float = 0.0) -> np.ndarray:
    """H / D / A label shown on the web: the favourite, or D when the favourite's win probability exceeds the draw
    probability by less than draw_margin (a tight match). The probabilities themselves are never changed."""
    top = np.maximum(P[:, 0], P[:, 2])
    fav = np.where(P[:, 0] >= P[:, 2], "H", "A")
    return np.where(top - P[:, 1] < draw_margin, "D", fav)


def pick_draw_margin(P, y) -> tuple[float, pd.DataFrame]:
    """Largest macro-F1 among the margins that cost at most DRAW_ACC_TOLERANCE accuracy (rolling dev)."""
    from sklearn.metrics import f1_score
    y = np.asarray(y)
    rows = []
    for d in DRAW_MARGINS:
        lab = result_label(P, d)
        rows.append({"draw_margin": d, "accuracy": float((lab == y).mean()), "macro_f1": float(f1_score(y, lab, average="macro")),
                     "draw_label_share": float((lab == "D").mean()),
                     "draw_label_precision": float((y[lab == "D"] == "D").mean()) if (lab == "D").any() else np.nan})
    t = pd.DataFrame(rows)
    ok = t[t.accuracy >= t.accuracy.iloc[0] - DRAW_ACC_TOLERANCE]
    return float(ok.loc[ok.macro_f1.idxmax(), "draw_margin"]), t


def score_table(M, P, draw_margin: float = 0.0):
    pred = result_label(P, draw_margin)
    hg, ag, likeliest = [], [], []
    for n in range(len(M)):
        masked = np.where(REGION[pred[n]], M[n], -1)
        i, j = np.unravel_index(masked.argmax(), masked.shape)
        gi, gj = np.unravel_index(M[n].argmax(), M[n].shape)
        hg.append(int(i)); ag.append(int(j)); likeliest.append(f"{gi}-{gj}")
    return pred, hg, ag, likeliest


# ---------------------------------------------------------------- train
def train(data, gate, cfg) -> ModuleResult:
    sp = gate.splits
    f = data.features
    played = f[f.status.eq("played") & f.result.isin(LABELS)].sort_values("date")
    train_, dev = played[played.ss.between(*sp["train"])], played[played.ss.between(*sp["dev"])]
    test = played[played.ss >= sp["test_from"]]
    registry_inputs = gate.registry[gate.registry.role.eq("model_input")].feature.tolist()
    lr_ok, lr_cond, lr_drop = gate.filter(registry_inputs, "hda")
    poi_ok, poi_cond, poi_drop = gate.filter(registry_inputs, "goals")
    dropped = {**{f"hda:{k}": v for k, v in lr_drop.items() if gate.status.get(k) != "rejected"},
               **{f"goals:{k}": v for k, v in poi_drop.items() if gate.status.get(k) != "rejected"}}
    print(f"  [4a] nhận định trận: train {len(train_)} | dev {len(dev)} | test {len(test)}; "
          f"duyệt hda {lr_ok}, goals {len(poi_ok)} cột; có điều kiện hda {len(lr_cond)}, goals {len(poi_cond)}")

    # goals: alpha + greedy over conditional attributes on the ROLLING Poisson NLL (8 seasons, never the test)
    folds = rolling_folds(played, ROLLING_FROM, sp["dev"][1])
    a0 = min(ALPHAS, key=lambda a: rolling_nll(folds, poi_ok, a))
    poi_feats, poi_log = greedy(poi_ok, poi_cond, lambda fs: rolling_nll(folds, fs, a0))
    # hda: greedy over conditional attributes on the fixed dev window (C of the approved set)
    C0, _, _ = tune(train_, dev, lr_ok, poi_feats, alpha=a0)
    lr_feats, lr_log = greedy(lr_ok, lr_cond, lambda fs: scores(
        Variant(fs, poi_feats, C0, a0).fit(train_).predict(dev)[0], dev.result)["log_loss"])
    C, alpha, dev_ll = tune(train_, dev, lr_feats, poi_feats, alpha=a0)
    fb_lr = [c for c in FALLBACK_LR if gate.allowed(c, "hda")]
    fb_poi = [c for c in FALLBACK_POI if gate.allowed(c, "goals")]
    fb_C, fb_alpha, _ = tune(train_, dev, fb_lr, fb_poi)

    # probability source, threshold and reliability on the rolling out-of-sample predictions
    P_roll, roll = rolling_predictions(folds, lr_feats, poi_feats, C, alpha)
    roll_dates = pd.concat([v.date for _, v in folds]).to_numpy()
    source_ll = {k: scores(P_roll[k], roll.result)["log_loss"] for k in SOURCES}
    source = min(source_ll, key=source_ll.get)

    # own-model blend: inputs the gate allows only from some season on (e.g. shots on target from 2013/14) get a
    # second goals model trained from that season; blend weight by rolling-origin, adopted only if the gate's
    # 'useful' rule holds on the rolling dev (95% CI of the log-loss change, weeks resampled, entirely < 0)
    own = gate.own_model(registry_inputs, "goals")
    own_feats = sorted(own)
    own_from = max(own.values()) if own else None
    own_w, own_table, P_sel = 1.0, [], P_roll[source]
    if own_feats and all(len(t[t.ss >= own_from]) >= 760 for t, _ in folds):
        P_own = np.vstack([Variant(lr_feats, poi_feats + own_feats, C, alpha, source).fit(t[t.ss >= own_from]).predict(v)[0]
                           for t, v in folds])
        base_loss = row_loss(P_roll[source], roll.result)
        for w in OWN_WEIGHTS:
            Pw = w * P_roll[source] + (1 - w) * P_own
            d_ = row_loss(Pw, roll.result) - base_loss
            lo, hi = week_ci(d_, roll_dates) if w < 1 else (0.0, 0.0)
            own_table.append({"weight_main": w, "rolling_log_loss": float(row_loss(Pw, roll.result).mean()),
                              "diff_vs_main": float(d_.mean()), "ci_low": lo, "ci_high": hi})
        best = min(own_table, key=lambda r: r["rolling_log_loss"])
        if best["weight_main"] < 1 and best["ci_high"] < 0:
            own_w = best["weight_main"]
            P_sel = own_w * P_roll[source] + (1 - own_w) * P_own
        print(f"       mô hình riêng {own_feats} (từ {own_from}): " + ", ".join(
            f"w={r['weight_main']} {r['rolling_log_loss']:.4f}" for r in own_table)
              + f" -> {'trộn w=' + str(own_w) if own_w < 1 else 'không dùng'}")
    sel_dev = selective_table(P_sel, roll.result)
    threshold = pick_threshold(sel_dev)
    strong_threshold = pick_threshold(sel_dev, STRONG_TARGET)
    draw_margin, draw_table = pick_draw_margin(P_sel, roll.result)
    print(f"       nhãn 'Hòa' khi đội mạnh hơn chỉ hơn P(hòa) < {draw_margin} (rolling dev: "
          f"macro-F1 {draw_table.macro_f1.iloc[0]:.3f} -> {draw_table.set_index('draw_margin').macro_f1[draw_margin]:.3f})")
    print(f"       main: LR {lr_feats} + lam_diff (C={C}); Poisson {poi_feats} (alpha={alpha})")
    print(f"       nguồn xác suất (rolling {ROLLING_FROM}-{sp['dev'][1]}, {len(roll)} trận): "
          + ", ".join(f"{k} {v:.4f}" for k, v in source_ll.items()) + f" -> {source}; ngưỡng 'không thua' {threshold}")

    # one test evaluation: train + dev
    trdev = pd.concat([train_, dev])
    prior = trdev.result.value_counts(normalize=True).reindex(LABELS).to_numpy()
    metrics = metric_rows(NAME, "M0 tần suất", scores(np.tile(prior, (len(test), 1)), test.result), len(test))
    preds = {}
    for name, v in [("main", Variant(lr_feats, poi_feats, C, alpha, source)),
                    ("fallback", Variant(fb_lr, fb_poi, fb_C, fb_alpha, source))]:
        Pall, M, lh, la = v.fit(trdev).predict_all(test)
        P = Pall[source]
        if name == "main" and own_w < 1:
            ov = Variant(lr_feats, poi_feats + own_feats, C, alpha, source).fit(trdev[trdev.ss >= own_from])
            P, M, lh, la = blend_predict({"main": v, "own": ov, "own_weight": own_w}, "main", test)
            metrics += metric_rows(NAME, "main không trộn mô hình riêng", {"log_loss": scores(Pall[source], test.result)["log_loss"]},
                                   len(test))
        preds[name] = (P, M, lh, la)
        metrics += metric_rows(NAME, name, {**scores(P, test.result), "goals_mae": float(
            (np.abs(lh - test.home_goals) + np.abs(la - test.away_goals)).mean() / 2)}, len(test))
        if name == "main":                      # transparency: every source on the test (the choice was made above)
            for k in SOURCES:
                metrics += metric_rows(NAME, f"main · nguồn {k}" + (" (được chọn)" if k == source else ""),
                                       {"log_loss": scores(Pall[k], test.result)["log_loss"],
                                        "rolling_dev_log_loss": source_ll[k]}, len(test))
    odds = test[["odds_home_prob", "odds_draw_prob", "odds_away_prob"]].to_numpy(float)
    ok = np.isfinite(odds).all(1)
    metrics += metric_rows(NAME, "(tham chiếu) mốc bên ngoài", scores(odds[ok] / odds[ok].sum(1, keepdims=True),
                                                                       test.result[ok]), int(ok.sum()))
    sel_test = selective_table(preds["main"][0], test.result)
    for r in sel_test.itertuples():
        metrics += metric_rows(NAME, f"main: kết luận 'không thua' khi tự tin ≥ {r.threshold:.2f}",
                               {"precision_not_lose": r.precision_not_lose, "coverage": r.coverage},
                               r.n_concluded, "ngưỡng được chọn" if r.threshold == threshold else "")

    P, M, lh, la = preds["main"]
    res, phg, pag, lk = score_table(M, P, draw_margin)
    metrics += classification_rows(P, M, test, res, phg, pag, lk, lh, la)
    tp = test[["match_id", "season", "date", "home_team", "away_team"]].copy()
    tp["p_home"], tp["p_draw"], tp["p_away"] = P.round(4).T
    tp["pred_result"], tp["pred_home_goals"], tp["pred_away_goals"], tp["likeliest_score"] = res, phg, pag, lk
    tp["exp_home_goals"], tp["exp_away_goals"] = lh.round(2), la.round(2)
    tp["conclusion"], conf = conclusion(P, tp.home_team, tp.away_team, threshold)
    tp["conclusion_level"] = conclusion_level(conf, threshold, strong_threshold)
    tp["confidence"] = np.round(conf, 4)
    tp["true_result"], tp["true_score"] = test.result.values, \
        test.home_goals.astype(int).astype(str).values + "-" + test.away_goals.astype(int).astype(str).values

    by_start = accuracy_by_train_start(played, sp, lr_feats, poi_feats, C, alpha, source)

    # reliability shown on the web: out-of-sample favourite hit rates (rolling seasons + test), by confidence bin
    rel = reliability_table(np.vstack([P_sel, preds["main"][0]]),
                            np.concatenate([roll.result.to_numpy(), test.result.to_numpy()]))

    # production: every played match
    main_v = Variant(lr_feats, poi_feats, C, alpha, source).fit(played)
    fb_v = Variant(fb_lr, fb_poi, fb_C, fb_alpha, source).fit(played)
    own_v = (Variant(lr_feats, poi_feats + own_feats, C, alpha, source).fit(played[played.ss >= own_from])
             if own_w < 1 else None)
    model = {"main": main_v, "fallback": fb_v, "own": own_v, "own_weight": own_w, "threshold": threshold,
             "strong_threshold": strong_threshold,
             "draw_margin": draw_margin,
             "labels": LABELS, "source": source, "reliability": rel, "trained_until": str(played.date.max()),
             "rows": len(played)}
    w = pd.concat([linear_weights(v.lr, v.lr_feats + ["lam_diff"], NAME, f"{n}: logistic H/D/A") for n, v in
                   [("main", main_v), ("fallback", fb_v)]] +
                  [linear_weights(v.poisson[k], v.poi_feats, NAME, f"{n}: poisson {side} goals", f"{side}_goals")
                   for n, v in [("main", main_v), ("fallback", fb_v)] for k, side in enumerate(["home", "away"])],
                  ignore_index=True)
    cols = ["match_id", "season", "ss", "date", "home_team", "away_team", "result", "home_goals", "away_goals"]
    training = played[cols + sorted(set(lr_feats + poi_feats + fb_lr + fb_poi))]
    sel = pd.concat([sel_dev.assign(split="dev"), sel_test.assign(split="test")])
    return ModuleResult(
        NAME, model,
        {"main": {"hda": lr_feats, "goals": poi_feats}, "fallback": {"hda": fb_lr, "goals": fb_poi},
         "own_model": {"goals": poi_feats + own_feats if own_w < 1 else [], "train_from": own_from, "weight_main": own_w},
         "dropped_by_gate": dropped},
        {"main": {"C": C, "alpha": alpha, "rho": main_v.rho, "dev_log_loss": dev_ll},
         "fallback": {"C": fb_C, "alpha": fb_alpha, "rho": fb_v.rho},
         "probability_source": source, "rolling_seasons": [ROLLING_FROM, sp["dev"][1]],
         "own_model_blend": own_table, "own_model_weight_main": own_w, "draw_margin": draw_margin,
         "rolling_log_loss_by_source": source_ll,
         "selective_threshold": threshold if np.isfinite(threshold) else None, "precision_target": PRECISION_TARGET,
         "strong_threshold": strong_threshold if np.isfinite(strong_threshold) else None, "strong_target": STRONG_TARGET,
         "greedy": {"goals": poi_log, "hda": lr_log}},
        metrics, w, training, tp, by_start,
        notes=[f"nguồn xác suất H/D/A chọn bằng rolling-origin {ROLLING_FROM}-{sp['dev'][1]}: {source}",
               f"ngưỡng kết luận 'không thua' (chọn trên rolling dev, đúng ≥ {PRECISION_TARGET:.0%}): {threshold}"],
        extra={"selective_table": sel, "reliability": rel, "own_table": pd.DataFrame(own_table), "draw_table": draw_table},
    )


def classification_rows(P, Mx, test, res, phg, pag, lk, lh, la) -> list[dict]:
    """The evaluation the project brief asks for (TV8): per-class precision / recall / F1, goal MAE / RMSE per side,
    exact-score hit rates."""
    from sklearn.metrics import precision_recall_fscore_support
    y = test.result.to_numpy()
    pr, rc, f1, sup = precision_recall_fscore_support(y, res, labels=LABELS, zero_division=0)
    rows = []
    for k, lab in enumerate(LABELS):
        rows += metric_rows(NAME, f"main · lớp {lab}", {"precision": pr[k], "recall": rc[k], "f1": f1[k],
                                                        "predicted_share": float((res == lab).mean())}, int(sup[k]))
    rows += metric_rows(NAME, "main · tổng hợp lớp", {"macro_f1": float(f1.mean()),
                                                      "weighted_f1": float((f1 * sup).sum() / sup.sum())}, len(y))
    hg, ag = test.home_goals.to_numpy(float), test.away_goals.to_numpy(float)
    true_score = test.home_goals.astype(int).astype(str).to_numpy() + "-" + test.away_goals.astype(int).astype(str).to_numpy()
    rows += metric_rows(NAME, "main · số bàn và tỉ số", {
        "home_goals_mae": float(np.abs(lh - hg).mean()), "away_goals_mae": float(np.abs(la - ag).mean()),
        "home_goals_rmse": float(np.sqrt(((lh - hg) ** 2).mean())), "away_goals_rmse": float(np.sqrt(((la - ag) ** 2).mean())),
        "total_goals_mae": float(np.abs(lh + la - hg - ag).mean()),
        "exact_score_hit_likeliest": float((np.array(lk) == true_score).mean()),
        "exact_score_hit_pred": float((np.char.add(np.char.add(np.array(phg).astype(str), "-"),
                                                   np.array(pag).astype(str)) == true_score).mean()),
        "top3_score_hit": float(np.mean([s in {f"{i}-{j}" for i, j in zip(*np.unravel_index(np.argsort(m.ravel())[::-1][:3], m.shape))}
                                         for s, m in zip(true_score, Mx)]))}, len(y))
    return rows


def accuracy_by_train_start(played, sp, lr_feats, poi_feats, C, alpha, source="logistic") -> pd.DataFrame:
    """Same table as Training ML/accuracy_by_train_start.csv: does older history help?"""
    dev = played[played.ss.between(*sp["dev"])]
    test = played[played.ss >= sp["test_from"]]
    rows, per_season = [], []
    for start in TRAIN_STARTS:
        tr = played[played.ss.between(start, sp["train"][1])]
        Pd = Variant(lr_feats, poi_feats, C, alpha, source).fit(tr).predict(dev)[0]
        v = Variant(lr_feats, poi_feats, C, alpha, source).fit(pd.concat([tr, dev]))
        Pt = v.predict(test)[0]
        sd, st = scores(Pd, dev.result), scores(Pt, test.result)
        rows.append({"module": NAME, "train_from": label_season(start), "start_year": start, "n_train": len(tr),
                     "acc_dev": sd["accuracy"], "acc_test": st["accuracy"], "logloss_dev": sd["log_loss"],
                     "logloss_test": st["log_loss"], "rps_test": st["rps"]})
        for s, g in test.groupby("season"):
            k = test.season.eq(s).to_numpy()
            per_season.append({"train_from": label_season(start), "test_season": s, "n": int(k.sum()),
                               **scores(Pt[k], g.result)})
    out = pd.DataFrame(rows)
    out.attrs["per_season"] = pd.DataFrame(per_season)
    return out


# ---------------------------------------------------------------- serve
def serving_plan(up: pd.DataFrame, main_feats: set, source_of: dict, stale: set, outdated: list):
    """Main model if all its attributes are present and fresh, else fallback (same rule as Training ML/predict.py)."""
    variant, flags, details = [], [], []
    stale_used = sorted({source_of.get(c, "") for c in main_feats} & stale)
    for _, r in up.iterrows():
        missing = sorted(c for c in main_feats if pd.isna(r.get(c)))
        use_fb = bool(outdated or missing or stale_used)
        fl, det = [], []
        if use_fb:
            fl.append("model_outdated" if outdated else "fallback_model")
            det += [f"thiếu {missing}"] if missing else []
            det += [f"nguồn cũ {stale_used}"] if stale_used else []
        windows = [r.get("home_window_n5", 5), r.get("away_window_n5", 5)]
        if any(pd.isna(w) or w < 5 for w in windows):          # NaN = no form window at all (e.g. a new club)
            fl.append("low_confidence")
            det.append("phong độ < 5 trận")
        variant.append("fallback" if use_fb else "main")
        flags.append(";".join(fl) or "ok")
        details.append("; ".join(det))
    return variant, flags, details


def predict(model: dict, data, gate, features_used: dict) -> pd.DataFrame:
    up = data.features[data.features.status.eq("upcoming")].copy()
    if up.empty:
        return pd.DataFrame()
    cols = ["match_id", "season", "date", "kickoff_time", "home_team", "away_team", "conclusion", "conclusion_level",
            "confidence",
            "p_home", "p_draw", "p_away", "pred_result", "pred_home_goals", "pred_away_goals", "likeliest_score",
            "top_scores", "exp_home_goals", "exp_away_goals", "hist_fav_win_rate", "hist_fav_not_lose_rate", "hist_n",
            "key_factors", "model_variant", "data_quality_flag", "flag_detail"]
    return predict_frame(model, up, gate, features_used).sort_values(["date", "kickoff_time"])[cols]


def predict_frame(model: dict, up: pd.DataFrame, gate, features_used: dict) -> pd.DataFrame:
    """Serving rule + model + conclusion for features.csv-shaped rows (scheduled fixtures or pairs.py rows).
    Returns `up` with the output columns added (+ top_scores)."""
    from pairs import top_scores
    up = up.copy()
    outdated = [f"{t}:{c}" for t, feats in features_used["main"].items() for c in feats if not gate.allowed(c, t)]
    main_feats = set(features_used["main"]["hda"]) | set(features_used["main"]["goals"])
    own_goals = features_used.get("own_model", {}).get("goals", [])
    if model.get("own") is not None and any(not gate.allowed(c, "goals") for c in own_goals):
        model = {**model, "own": None}          # the gate withdrew an own-model input: serve the main model alone
    up["model_variant"], up["data_quality_flag"], up["flag_detail"] = serving_plan(
        up, main_feats, gate.source, gate.stale_sources(), outdated)
    parts = []
    for name, d in up.groupby("model_variant"):
        P, M, lh, la = blend_predict(model, name, d)
        res, hg, ag, lk = score_table(M, P, model.get("draw_margin", 0.0))
        d = d.copy()
        d["p_home"], d["p_draw"], d["p_away"] = P.round(4).T
        d["pred_result"], d["pred_home_goals"], d["pred_away_goals"], d["likeliest_score"] = res, hg, ag, lk
        d["exp_home_goals"], d["exp_away_goals"] = lh.round(2), la.round(2)
        d["conclusion"], conf = conclusion(P, d.home_team, d.away_team, model["threshold"])
        d["conclusion_level"] = conclusion_level(conf, model["threshold"], model.get("strong_threshold"))
        d["confidence"] = np.round(conf, 4)
        rel = reliability_of(conf, model.get("reliability"))
        for c in rel:
            d[c] = rel[c].to_numpy()
        d["top_scores"] = top_scores(M)
        d["key_factors"] = explain(model[name], d, d.home_team.tolist(), d.away_team.tolist())
        parts.append(d)
    return pd.concat(parts).loc[up.index]
