"""Train the H/D/A + score models (TV7) behind the EDA readiness gate.

Model family = notebook EPL_train_dev_test_.ipynb, model M3:
  Poisson regressions for home / away goals -> lam_h, lam_a (out-of-fold on the training set) -> Dixon-Coles rho;
  multinomial logistic regression on the H/D/A features + lam_diff.
Only features that config + feature_registry.csv allow are used; conditional ones only if they lower dev log loss.
Two variants are trained: 'main' and 'fallback' (Elo + form only, all from football-data: used by predict.py when a
main feature is missing or its source is stale).

Writes Training ML/models/: models.joblib, model_features.json (read back by EDA readiness: feedback to TV7),
MODEL_CARD.md, test_metrics.csv, predictions_test.csv.
Usage: python "Training ML/train.py"            exit 2 = readiness gate closed (message says who has to fix it)
"""
from __future__ import annotations

import json
import warnings
from datetime import datetime, timedelta, timezone

import joblib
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

import readiness_gate as rg

warnings.filterwarnings("ignore")
SEED = 42
LABELS = ["H", "D", "A"]
MAX_GOALS = 10
C_GRID = [0.01, 0.03, 0.1, 0.3, 1.0]
ALPHAS = [0.01, 0.1, 1.0]
PRODUCTION_REFIT_ALL = True     # after the one test evaluation, refit on every played match for predicting 2026/27

# Candidate features (the notebook's M3 / Poisson sets). The gate removes what the registry does not allow.
LR_CANDIDATES = ["elo_diff", "diff_points5", "diff_goals_for5", "diff_goals_against5", "diff_ppg", "position_diff"]
POI_CANDIDATES = ["elo_diff", "home_goals_for5", "home_goals_against5", "away_goals_for5", "away_goals_against5",
                  "home_home_goals_for5", "away_away_goals_against5", "diff_xg5", "diff_xga5"]
FALLBACK_LR = ["elo_diff", "diff_points5", "diff_goals_for5", "diff_goals_against5"]
FALLBACK_POI = ["elo_diff", "home_goals_for5", "home_goals_against5", "away_goals_for5", "away_goals_against5"]


# ---------------------------------------------------------------- model pieces (same as the notebook)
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


def metrics(P, y, name):
    Y = onehot(y)
    c = np.cumsum(P, 1)[:, :2] - np.cumsum(Y, 1)[:, :2]
    return {"model": name, "n": len(y), "log_loss": float(-np.log(np.clip((P * Y).sum(1), 1e-15, 1)).mean()),
            "rps": float((c ** 2).sum(1).mean() / 2), "brier": float(((P - Y) ** 2).sum(1).mean()),
            "accuracy": float((np.array(LABELS)[P.argmax(1)] == np.asarray(y)).mean())}


class Variant:
    """Poisson (lam_h, lam_a) + Dixon-Coles rho + LR on lr_feats + lam_diff."""

    def __init__(self, lr_feats, poi_feats, C, alpha):
        self.lr_feats, self.poi_feats, self.C, self.alpha = lr_feats, poi_feats, C, alpha

    def fit(self, tr):
        tr = tr.copy()
        tr["lam_h"], tr["lam_a"] = oof_lams(tr, self.poi_feats, self.alpha)
        tr["lam_diff"] = tr.lam_h - tr.lam_a
        self.poisson = fit_poisson(tr, self.poi_feats, self.alpha)
        self.rho = fit_rho(tr.lam_h, tr.lam_a, tr.home_goals, tr.away_goals)
        self.lr = Pipeline(prep() + [("lr", LogisticRegression(C=self.C, max_iter=5000))])
        self.lr.fit(tr[self.lr_feats + ["lam_diff"]], tr.result)
        return self

    def lams(self, d):
        return self.poisson[0].predict(d[self.poi_feats]), self.poisson[1].predict(d[self.poi_feats])

    def predict(self, d):
        """-> (P[H, D, A], score matrix, lam_h, lam_a)"""
        lh, la = self.lams(d)
        X = d[self.lr_feats].assign(lam_diff=lh - la)
        P = self.lr.predict_proba(X)[:, [list(self.lr.classes_).index(k) for k in LABELS]]
        return P, score_matrix(lh, la, self.rho), lh, la


def tune(tr, dev, lr_feats, poi_feats):
    """alpha by dev MAE of goals (as the notebook), then C by dev log loss."""
    best_a = min(ALPHAS, key=lambda a: np.mean([np.abs(m.predict(dev[poi_feats]) - dev[t]).mean()
                                                  for m, t in zip(fit_poisson(tr, poi_feats, a),
                                                                  ["home_goals", "away_goals"])]))
    res = {C: metrics(Variant(lr_feats, poi_feats, C, best_a).fit(tr).predict(dev)[0], dev.result, "")["log_loss"]
           for C in C_GRID}
    best_c = min(res, key=res.get)
    return best_c, best_a, res[best_c]


def score_table(M, P):
    pred = np.array(LABELS)[P.argmax(1)]
    hg, ag, likeliest = [], [], []
    for n in range(len(M)):
        masked = np.where(REGION[pred[n]], M[n], -1)
        i, j = np.unravel_index(masked.argmax(), masked.shape)
        gi, gj = np.unravel_index(M[n].argmax(), M[n].shape)
        hg.append(int(i)); ag.append(int(j)); likeliest.append(f"{gi}-{gj}")
    return pred, hg, ag, likeliest


# ---------------------------------------------------------------- main
def main():
    gate = rg.load("train")
    sp = gate.splits
    f = pd.read_csv(rg.DATA_DIR / "features.csv", low_memory=False)
    f["ss"] = f.season.astype(str).str[:4].astype(int)
    played = f[f.status.eq("played") & f.result.isin(LABELS)].sort_values("date")
    train = played[played.ss.between(*sp["train"])]
    dev = played[played.ss.between(*sp["dev"])]
    test = played[played.ss >= sp["test_from"]]
    print(f"train {len(train)} | dev {len(dev)} | test {len(test)} (from {sp['test_from']})")

    # features allowed by the registry
    lr_ok, lr_cond, lr_drop = gate.filter(LR_CANDIDATES, "hda")
    poi_ok, poi_cond, poi_drop = gate.filter(POI_CANDIDATES, "goals")
    dropped = {**{f"hda:{k}": v for k, v in lr_drop.items()}, **{f"goals:{k}": v for k, v in poi_drop.items()}}
    for k, v in dropped.items():
        print(f"  dropped {k:28s} ({v})")
    # conditional features: keep the group only if it lowers dev log loss (condition 'CI contains 0')
    poi_feats = poi_ok + poi_cond
    C, alpha, ll_base = tune(train, dev, lr_ok, poi_feats)
    lr_feats, dev_check = lr_ok, {"base": lr_ok, "dev_log_loss_base": ll_base}
    if lr_cond:
        C2, a2, ll_cond = tune(train, dev, lr_ok + lr_cond, poi_feats)
        dev_check.update(conditional=lr_cond, dev_log_loss_with=ll_cond, kept=ll_cond < ll_base)
        print(f"  dev check conditional {lr_cond}: {ll_base:.4f} -> {ll_cond:.4f} "
              f"({'kept' if ll_cond < ll_base else 'not kept'})")
        if ll_cond < ll_base:
            lr_feats, C, alpha = lr_ok + lr_cond, C2, a2
    fb_lr = [c for c in FALLBACK_LR if gate.allowed(c, "hda")]
    fb_poi = [c for c in FALLBACK_POI if gate.allowed(c, "goals")]
    fb_C, fb_alpha, _ = tune(train, dev, fb_lr, fb_poi)
    print(f"main    : LR {lr_feats} + lam_diff (C={C}), Poisson {poi_feats} (alpha={alpha})")
    print(f"fallback: LR {fb_lr} + lam_diff (C={fb_C}), Poisson {fb_poi} (alpha={fb_alpha})")

    # one evaluation on test, models trained on train + dev
    trdev = pd.concat([train, dev])
    rows, preds = [], {}
    prior = trdev.result.value_counts(normalize=True).reindex(LABELS).to_numpy()
    rows.append(metrics(np.tile(prior, (len(test), 1)), test.result, "M0 tần suất"))
    for name, v in [("main", Variant(lr_feats, poi_feats, C, alpha)), ("fallback", Variant(fb_lr, fb_poi, fb_C, fb_alpha))]:
        P, M, lh, la = v.fit(trdev).predict(test)
        preds[name] = (P, M, lh, la)
        rows.append(metrics(P, test.result, name))
    odds = test[["odds_home_prob", "odds_draw_prob", "odds_away_prob"]].to_numpy(float)
    ok = np.isfinite(odds).all(1)
    rows.append(metrics(odds[ok] / odds[ok].sum(1, keepdims=True), test.result[ok], "(tham chiếu) mốc bên ngoài"))
    board = pd.DataFrame(rows)
    print(board.round(4).to_string(index=False))

    rg.MODELS.mkdir(parents=True, exist_ok=True)
    board.to_csv(rg.MODELS / "test_metrics.csv", index=False)
    P, M, lh, la = preds["main"]
    r, phg, pag, lk = score_table(M, P)
    pt = test[["match_id", "season", "date", "home_team", "away_team"]].copy()
    pt["p_home"], pt["p_draw"], pt["p_away"] = P.round(4).T
    pt["pred_result"], pt["pred_home_goals"], pt["pred_away_goals"], pt["likeliest_score"] = r, phg, pag, lk
    pt["exp_home_goals"], pt["exp_away_goals"] = lh.round(2), la.round(2)
    pt["true_result"] = test.result.values
    pt.to_csv(rg.MODELS / "predictions_test.csv", index=False)

    # production models
    prod = played if PRODUCTION_REFIT_ALL else trdev
    main_v = Variant(lr_feats, poi_feats, C, alpha).fit(prod)
    fb_v = Variant(fb_lr, fb_poi, fb_C, fb_alpha).fit(prod)
    joblib.dump({"main": main_v, "fallback": fb_v, "labels": LABELS, "max_goals": MAX_GOALS}, rg.MODELS / "models.joblib")
    now = datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")
    mf = {
        "trained_at": now, "features_sha256": gate.report["inputs"]["features_sha256"],
        "readiness_created_at": gate.report["created_at"], "readiness_verdict": gate.report["verdict"],
        "registry_sha256": rg.sha256(rg.READY / "feature_registry.csv"),
        "production_rows": len(prod), "production_until": str(prod.date.max()),
        "models": {"main": {"hda": lr_feats, "goals": poi_feats}, "fallback": {"hda": fb_lr, "goals": fb_poi}},
        "hyperparameters": {"main": {"C": C, "alpha": alpha, "rho": main_v.rho},
                            "fallback": {"C": fb_C, "alpha": fb_alpha, "rho": fb_v.rho}},
        "dropped_by_gate": dropped, "dev_check": dev_check,
    }
    (rg.MODELS / "model_features.json").write_text(json.dumps(mf, ensure_ascii=False, indent=2, default=str),
                                                   encoding="utf-8")
    card = [f"# MODEL CARD", "", f"- Huấn luyện: {now}; dữ liệu features.csv `{mf['features_sha256'][:12]}…` "
            f"(readiness {gate.report['verdict']}, {gate.report['created_at']})",
            f"- Chia: train {sp['train']}, dev {sp['dev']}, test từ {sp['test_from']} (config/splits.json)",
            f"- Mô hình chính: LR {lr_feats} + lam_diff (C={C}); Poisson {poi_feats} (alpha={alpha}); "
            f"Dixon-Coles rho={main_v.rho:.4f}",
            f"- Mô hình dự phòng: LR {fb_lr} + lam_diff; Poisson {fb_poi}",
            f"- Bị cổng loại: {dropped or 'không'}", "", "## Kết quả test (một lần, mô hình học trên train + dev)", "",
            "| " + " | ".join(board.columns) + " |", "|" + "---|" * len(board.columns),
            *["| " + " | ".join(f"{v:.4f}" if isinstance(v, float) else str(v) for v in row) + " |"
              for row in board.itertuples(index=False)],
            "",f"- Mô hình dùng để dự đoán học trên {len(prod)} trận đến {prod.date.max()}"]
    (rg.MODELS / "MODEL_CARD.md").write_text("\n".join(card) + "\n", encoding="utf-8")
    print(f"written {rg.MODELS}: models.joblib, model_features.json, MODEL_CARD.md, test_metrics.csv, predictions_test.csv")


if __name__ == "__main__":
    # run through the module 'train' so models.joblib stores train.Variant (not __main__.Variant): predict.py can load it
    import train
    train.main()
