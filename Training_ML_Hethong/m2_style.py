"""Module 2. Hồ sơ phong cách - how a team plays compared with teams of the same strength.

Unit: one team-season (mean of each match statistic). For each statistic the readiness gate approved:
  1. linear regression  statistic ~ Elo          -> residual = style beyond strength, standardized (z)
  2. PCA on the residual z of every statistic   -> style axes (only the axes the gate found stable are 'usable')
  3. k nearest neighbours on the residual z      -> the most similar team-seasons in history
Learnt on completed seasons up to dev; one test evaluation on the completed test seasons:
  - Elo R² of each statistic and season-to-season persistence of the residual (style must repeat to be style),
  - share of test variance the train axes explain,
  - "who is this?": from a team's profile in season t+1, is its own season t the nearest profile (hit@1, hit@3)?
Production: refit on every completed season; serving = the running season so far.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.linear_model import LinearRegression
from sklearn.neighbors import NearestNeighbors

from common import ModuleResult, metric_rows, r2, team_matches

NAME = "style"
N_AXES = 3
MIN_MATCHES_NOW = 5
LABEL = {"possession": "kiểm soát bóng", "passes": "số đường chuyền", "pass_accuracy": "chuyền chính xác",
         "shots": "cú sút", "shots_inside_box": "sút trong vòng cấm", "shots_outside_box": "sút ngoài vòng cấm",
         "big_chances": "cơ hội lớn", "tackles": "tắc bóng", "interceptions": "cắt bóng", "clearances": "phá bóng",
         "duels_won": "tranh chấp thắng", "fouls": "phạm lỗi", "yellow_cards": "thẻ vàng", "corners": "phạt góc",
         "saves": "cứu thua", "touches_opp_box": "chạm bóng vòng cấm đối phương"}


def team_seasons(tm: pd.DataFrame, feats: list[str]) -> pd.DataFrame:
    agg = {"elo": ("elo", "mean"), "n_matches": ("match_id", "size"), **{b: (f"st_{b}", "mean") for b in feats}}
    ts = tm.groupby(["season", "team"]).agg(**agg).reset_index()
    ts["ss"] = ts.season.str[:4].astype(int)
    return ts


class StyleModel:
    """Per-statistic Elo regression + residual standardization + PCA + nearest-neighbour library."""

    def __init__(self, feats: list[str], n_axes: int = N_AXES):
        self.feats, self.n_axes = feats, n_axes

    def fit(self, ts: pd.DataFrame):
        d = ts.dropna(subset=self.feats + ["elo"])
        self.reg = {b: LinearRegression().fit(d[["elo"]], d[b]) for b in self.feats}
        R = self._resid(d)
        self.mu, self.sd = R.mean(), R.std()
        Z = (R - self.mu) / self.sd
        self.pca = PCA(n_components=min(self.n_axes, len(self.feats)), random_state=0).fit(Z)
        self.library = d[["season", "team"]].reset_index(drop=True)
        self.knn = NearestNeighbors(n_neighbors=min(5, len(d))).fit(Z.to_numpy())
        self.elo_r2 = {b: r2(d[b], self.reg[b].predict(d[["elo"]])) for b in self.feats}
        self.n_rows = len(d)
        return self

    def _resid(self, d: pd.DataFrame) -> pd.DataFrame:
        return pd.DataFrame({b: d[b] - self.reg[b].predict(d[["elo"]]) for b in self.feats}, index=d.index)

    def z(self, d: pd.DataFrame) -> pd.DataFrame:
        return (self._resid(d) - self.mu) / self.sd

    def axes(self, d: pd.DataFrame) -> np.ndarray:
        return self.pca.transform(self.z(d))

    def neighbours(self, d: pd.DataFrame, k: int = 3):
        dist, idx = self.knn.kneighbors(self.z(d).to_numpy(), n_neighbors=k)
        return dist, idx


def persistence(model: StyleModel, ts: pd.DataFrame, seasons: list[int]) -> dict:
    """Correlation of the residual z of the same team in season t and t+1, for t+1 in `seasons`."""
    d = ts.dropna(subset=model.feats + ["elo"])
    Z = model.z(d).assign(team=d.team.values, ss=d.ss.values)
    nxt = Z.assign(ss=Z.ss - 1)
    pairs = Z.merge(nxt, on=["team", "ss"], suffixes=("", "_next"))
    pairs = pairs[(pairs.ss + 1).isin(seasons)]
    per = {b: float(pairs[b].corr(pairs[f"{b}_next"])) for b in model.feats}
    return {"per_feature": per, "n_pairs": len(pairs), "pairs": pairs}


def identify(model: StyleModel, ts: pd.DataFrame, seasons: list[int]) -> dict:
    """From a team's profile in season s, is its own season s-1 among the nearest profiles of season s-1?"""
    d = ts.dropna(subset=model.feats + ["elo"])
    Z = model.z(d).assign(team=d.team.values, ss=d.ss.values)
    hits1, hits3, n = 0, 0, 0
    for s in seasons:
        now, prev = Z[Z.ss == s], Z[Z.ss == s - 1]
        both = set(now.team) & set(prev.team)
        if not both:
            continue
        P = prev[model.feats].to_numpy()
        for _, r in now[now.team.isin(both)].iterrows():
            dist = np.linalg.norm(P - r[model.feats].to_numpy(float), axis=1)
            order = prev.team.to_numpy()[np.argsort(dist)]
            hits1 += order[0] == r.team
            hits3 += r.team in order[:3]
            n += 1
    return {"hit1": hits1 / n if n else np.nan, "hit3": hits3 / n if n else np.nan, "n": n}


def train(data, gate, cfg) -> ModuleResult:
    feats = list(gate.module_features(NAME))
    tm = team_matches(data.matches, data.features, feats)
    done = team_seasons(tm[tm.season.ne(data.current_season)], feats)
    sp = gate.splits
    fit_rows = done[done.ss <= sp["dev"][1]]
    test_seasons = sorted(int(s) for s in done.ss.unique() if s >= sp["test_from"])
    model = StyleModel(feats).fit(fit_rows)
    print(f"  [2] phong cách: {len(feats)} chỉ số, học trên {model.n_rows} mùa giải của các đội; test {test_seasons}")

    test = done[done.ss.isin(test_seasons)].dropna(subset=feats + ["elo"])
    pers = persistence(model, done, test_seasons)
    ident = identify(model, done, test_seasons)
    Zt = model.z(test)
    var_total = float((Zt ** 2).to_numpy().sum())
    proj = model.pca.transform(Zt)
    explained_test = [float((proj[:, i] ** 2).sum() / var_total) for i in range(proj.shape[1])]
    elo_r2_test = {b: r2(test[b], model.reg[b].predict(test[["elo"]])) for b in feats}
    vals = {"mean_persistence": float(np.nanmean(list(pers["per_feature"].values()))),
            "min_persistence": float(np.nanmin(list(pers["per_feature"].values()))),
            "identify_hit1": ident["hit1"], "identify_hit3": ident["hit3"],
            "identify_random_hit1": 1 / 20, "identify_random_hit3": 3 / 20,
            **{f"axis{i + 1}_explained_test": v for i, v in enumerate(explained_test)},
            **{f"axis{i + 1}_explained_train": float(v) for i, v in enumerate(model.pca.explained_variance_ratio_)}}
    metrics = metric_rows(NAME, "elo-regression + PCA + kNN", vals, len(test),
                          f"{pers['n_pairs']} cặp mùa liên tiếp, {ident['n']} lần nhận diện")
    for b in feats:
        metrics += metric_rows(NAME, f"chỉ số {b}", {"persistence_test": pers["per_feature"][b],
                                                    "elo_r2_train": model.elo_r2[b], "elo_r2_test": elo_r2_test[b]},
                               len(test))

    # production on every completed season
    prod = StyleModel(feats).fit(done)
    stab = (gate.report.get("style_axes") or {}).get("stability_by_axis", [])
    min_stab = cfg.get("style", {}).get("axis_stability_min", 0.70)
    prod.usable_axes = [i + 1 for i, s in enumerate(stab) if s >= min_stab]
    w = pd.concat([
        pd.DataFrame([{"module": NAME, "model": "elo-regression", "target": b, "feature": "elo",
                       "coef_standardized": np.nan, "coef_raw_unit": float(prod.reg[b].coef_[0]),
                       "feature_mean": float(prod.reg[b].intercept_), "feature_scale": float(prod.sd[b])}
                      for b in feats]),
        pd.DataFrame([{"module": NAME, "model": f"pca axis {i + 1}", "target": f"axis{i + 1}", "feature": b,
                       "coef_standardized": float(prod.pca.components_[i, j]), "coef_raw_unit": np.nan,
                       "feature_mean": np.nan, "feature_scale": np.nan}
                      for i in range(prod.pca.n_components_) for j, b in enumerate(feats)]),
    ], ignore_index=True)
    tp = pers["pairs"][["team", "ss"] + feats].rename(columns={"ss": "season_start"})
    return ModuleResult(NAME, prod, {"statistics": feats, "usable_axes": prod.usable_axes},
                        {"n_axes": prod.pca.n_components_, "k_neighbours": 3, "axis_stability_gate": stab},
                        metrics, w, done, tp,
                        notes=[f"trục dùng được (độ ổn định ≥ {min_stab}): {prod.usable_axes or 'không'}",
                               "elo-regression: coef_raw_unit = hệ số Elo, feature_mean = hệ số chặn, "
                               "feature_scale = độ lệch chuẩn phần dư"])


def predict(model: StyleModel, data) -> pd.DataFrame:
    tm = team_matches(data.matches, data.features, model.feats)
    now = team_seasons(tm[tm.season.eq(data.current_season)], model.feats)
    now = now[now.n_matches >= MIN_MATCHES_NOW].dropna(subset=model.feats + ["elo"]).reset_index(drop=True)
    Z = model.z(now).reset_index(drop=True)
    A = model.axes(now)
    dist, idx = model.neighbours(now, 3)
    out = now[["season", "team", "n_matches"]].copy()
    for b in model.feats:
        out[f"z_{b}"] = Z[b].round(2)
        out[f"rank_{b}"] = Z[b].rank(ascending=False, method="min").astype(int)   # 1 = most, vs same strength
    for i in range(A.shape[1]):
        out[f"axis{i + 1}"] = A[:, i].round(2)
    out["usable_axes"] = ",".join(map(str, getattr(model, "usable_axes", [])))
    lib = model.library
    out["similar_1"] = [f"{lib.team[j[0]]} {lib.season[j[0]]}" for j in idx]
    out["similar_2"] = [f"{lib.team[j[1]]} {lib.season[j[1]]}" for j in idx]
    out["similar_distance"] = dist[:, 0].round(2)

    def describe(z: pd.Series) -> str:
        top, low = z.sort_values(ascending=False).head(2), z.sort_values().head(2)
        hi = [f"{LABEL.get(b, b)} cao hơn đội cùng tầm ({v:+.1f})" for b, v in top.items() if v >= 0.8]
        lo = [f"{LABEL.get(b, b)} thấp hơn đội cùng tầm ({v:+.1f})" for b, v in low.items() if v <= -0.8]
        return "; ".join(hi + lo) or "không có nét nổi bật so với các đội cùng sức mạnh"

    out["profile"] = [describe(Z.loc[i]) for i in Z.index]
    return out
