"""Kiểm chứng những gì web (TV6) hiển thị từ mô-đun 4a, và thử các hướng cải thiện. Chạy SAU train.py:
    python Training_ML_Hethong/evaluate_system.py            (~8 phút: mục 2 dựng lại đặc trưng mỗi tuần của tập test)
    python Training_ML_Hethong/evaluate_system.py --quick    (mục 2 chỉ lấy 1 mốc / 4 tuần, ~2 phút)

Mọi đánh giá dùng mô hình "tập test" (học trên train + dev, cùng đầu vào và siêu tham số với mô hình đang phục vụ),
không dùng mô hình production (đã học cả mùa test). Ghi models/evaluation/*.csv và models/EVALUATION.md.

  1. Cặp đấu bất kỳ = trận trong lịch?   pairs.py cho 51 trận có trong lịch phải ra đúng predictions.csv.
  2. Độ cũ của trạng thái.                Web dự đoán cặp bất kỳ bằng trạng thái HÔM NAY. Nếu trận thật diễn ra sau
     k ngày thì mất bao nhiêu? Mỗi mốc c (mỗi tuần của các mùa test): chỉ giữ kết quả trước c, mọi trận còn lại
     của mùa thành "sắp đá" -> build_features của TV2 -> dự đoán; so với dự đoán bằng features.csv thật (trạng thái
     ngay trước trận). Chênh log loss theo số ngày, khoảng tin cậy bootstrap theo mốc.
  3. Xác suất trên web có đáng tin không? Độ hiệu chỉnh từng lớp (H/D/A), theo mùa; mô hình có bao giờ chọn "hòa";
     tỉ số (ma trận Poisson) có cùng chiều với xác suất H/D/A (logistic) không; so với nhà cái (bootstrap theo vòng).
  4. Hướng cải thiện, chọn trên DEV (quy tắc của cổng readiness), test chỉ để báo cáo:
     trọng số mẫu theo độ mới của mùa (chu kỳ bán rã), hiệu chỉnh lại hệ số chặn H/D/A trên dev.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import warnings
from datetime import datetime, timedelta, timezone

import joblib
import numpy as np
import pandas as pd
from scipy.optimize import minimize

import common
import m4a_match as M
import pairs
import readiness_gate as rg
from m2_style import StyleModel  # noqa: F401  (classes needed to unpickle models.joblib)
from m4a_match import ClipPercentile, Variant  # noqa: F401
from m4c_tactics import OVR  # noqa: F401

warnings.filterwarnings("ignore")
OUT = rg.MODELS / "evaluation"
LABELS = common.LABELS
B = 2000
HORIZON_BUCKETS = [(0, 6, "0-6 ngày"), (7, 13, "7-13 ngày"), (14, 27, "2-4 tuần"), (28, 55, "4-8 tuần"),
                   (56, 400, "trên 8 tuần")]
RNG = np.random.default_rng(common.SEED)


# ---------------------------------------------------------------- helpers
def row_ll(P, y) -> np.ndarray:
    Y = M.onehot(y)
    return -np.log(np.clip((P * Y).sum(1), 1e-15, 1))


def cluster_ci(diff: np.ndarray, groups: np.ndarray, b: int = B) -> tuple[float, float, float]:
    """mean of diff, 95% bootstrap CI resampling whole groups (cut dates / match days)."""
    g = pd.Series(diff).groupby(groups)
    s, n = g.sum().to_numpy(), g.size().to_numpy()
    idx = RNG.integers(0, len(s), size=(b, len(s)))
    boot = s[idx].sum(1) / n[idx].sum(1)
    return float(diff.mean()), float(np.percentile(boot, 2.5)), float(np.percentile(boot, 97.5))


class Served:
    """Test-time main + fallback models and the serving rule (main if every main input is present)."""

    def __init__(self, prod: dict, trdev: pd.DataFrame, own_start: int | None = None):
        src = getattr(prod["main"], "source", "logistic")
        self.main = Variant(prod["main"].lr_feats, prod["main"].poi_feats, prod["main"].C, prod["main"].alpha, src).fit(trdev)
        fb = prod["fallback"]
        self.fb = Variant(fb.lr_feats, fb.poi_feats, fb.C, fb.alpha, src).fit(trdev)
        self.main_feats = sorted(set(self.main.lr_feats) | set(self.main.poi_feats))
        own, w = prod.get("own"), prod.get("own_weight", 1.0)
        start = own_start
        self.model = {"main": self.main, "fallback": self.fb, "own": None, "own_weight": 1.0}
        if own is not None and w < 1 and start is not None:
            self.model["own"] = Variant(own.lr_feats, own.poi_feats, own.C, own.alpha, own.source).fit(
                trdev[trdev.ss >= start])
            self.model["own_weight"] = w

    def predict(self, d: pd.DataFrame):
        use_main = d[self.main_feats].notna().all(1).to_numpy()
        P = np.zeros((len(d), 3))
        M_ = np.zeros((len(d), M.MAX_GOALS + 1, M.MAX_GOALS + 1))
        for mask, name in ((use_main, "main"), (~use_main, "fallback")):
            if mask.any():
                p, m, _, _ = M.blend_predict(self.model, name, d[mask])
                P[mask], M_[mask] = p, m
        return P, M_, use_main


# ---------------------------------------------------------------- 1. pairs vs scheduled fixtures
def pair_consistency(models, data, gate, mf) -> pd.DataFrame:
    fu = mf["modules"]["match"]["features"]
    sched = M.predict(models["match"], data, gate, fu)
    if sched.empty:
        return pd.DataFrame()
    P = pairs.predict_pairs(models["match"], data, gate, fu)
    j = sched.merge(P, left_on="match_id", right_on="scheduled_match_id", suffixes=("_lich", "_cap"))
    dp = np.abs(j[["p_home_lich", "p_draw_lich", "p_away_lich"]].to_numpy()
                - j[["p_home_cap", "p_draw_cap", "p_away_cap"]].to_numpy()).max(1)
    return pd.DataFrame({"match_id": j.match_id, "home_team": j.home_team_lich, "away_team": j.away_team_lich,
                         "max_abs_prob_diff": dp, "same_variant": j.model_variant_lich.eq(j.model_variant_cap),
                         "same_conclusion": j.conclusion_lich.eq(j.conclusion_cap),
                         "same_score": j.likeliest_score_lich.eq(j.likeliest_score_cap)})


# ---------------------------------------------------------------- 2. staleness of the state
def staleness(data, served: Served, test: pd.DataFrame, step_weeks: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    m = data.matches
    exact = test.set_index("match_id")
    P_ex, _, _ = served.predict(test)
    ll_exact = pd.Series(row_ll(P_ex, test.result), index=test.match_id)
    rows = []
    for season, g in test.groupby("season"):
        start, end = pd.to_datetime(g.date).min(), pd.to_datetime(g.date).max()
        for cut in pd.date_range(start, end, freq=f"{7 * step_weeks}D"):
            t0 = time.time()
            ff = pairs.frozen_features(m, cut, season)
            ff = ff[ff.match_id.isin(exact.index)].copy()
            if ff.empty:
                continue
            ff["ss"] = int(season[:4])
            y = exact.loc[ff.match_id, "result"].to_numpy()
            P, _, used_main = served.predict(ff)
            ll = row_ll(P, y)
            rows.append(pd.DataFrame({"cut": cut.date(), "season": season, "match_id": ff.match_id.values,
                                      "days_ahead": (pd.to_datetime(ff.date) - cut).dt.days.values,
                                      "ll_frozen": ll, "ll_exact": ll_exact.loc[ff.match_id].to_numpy(),
                                      "acc_frozen": (np.array(LABELS)[P.argmax(1)] == y),
                                      "main_model": used_main}))
            print(f"  [2] {season} mốc {cut.date()}: {len(ff)} trận ({time.time() - t0:.1f}s)", flush=True)
    det = pd.concat(rows, ignore_index=True)
    det["diff"] = det.ll_frozen - det.ll_exact
    summ = []
    for lo, hi, name in HORIZON_BUCKETS:
        k = det.days_ahead.between(lo, hi)
        if not k.any():
            continue
        x = det[k]
        mean, low, high = cluster_ci(x["diff"].to_numpy(), x.cut.astype(str).to_numpy())
        summ.append({"horizon": name, "rows": int(k.sum()), "cuts": x.cut.nunique(),
                     "log_loss_exact": x.ll_exact.mean(), "log_loss_frozen": x.ll_frozen.mean(),
                     "diff": mean, "ci_low": low, "ci_high": high, "accuracy_frozen": x.acc_frozen.mean(),
                     "share_main_model": x.main_model.mean()})
    return pd.DataFrame(summ), det


# ---------------------------------------------------------------- 3. calibration / coherence / benchmark
def calibration(P: np.ndarray, test: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, dict]:
    y = test.result.to_numpy()
    bins = np.array([0, .1, .2, .3, .4, .5, .6, .7, .8, 1.0])
    rel = []
    ece = {}
    for k, lab in enumerate(LABELS):
        b = np.clip(np.digitize(P[:, k], bins) - 1, 0, len(bins) - 2)
        e = 0.0
        for i in range(len(bins) - 1):
            s = b == i
            if not s.any():
                continue
            freq = float((y[s] == lab).mean())
            rel.append({"class": lab, "bin": f"{bins[i]:.1f}–{bins[i + 1]:.1f}".replace(".", ","), "n": int(s.sum()),
                        "mean_prob": float(P[s, k].mean()), "observed": freq})
            e += s.mean() * abs(P[s, k].mean() - freq)
        ece[lab] = e
    seas = []
    for s, g in test.reset_index(drop=True).groupby("season"):
        i = g.index.to_numpy()
        seas.append({"season": s, "n": len(i), **{f"mean_p_{l}": float(P[i, k].mean()) for k, l in enumerate(LABELS)},
                     **{f"freq_{l}": float((g.result == l).mean()) for l in LABELS}})
    return pd.DataFrame(rel), pd.DataFrame(seas), ece


def coherence(P: np.ndarray, Mx: np.ndarray, test: pd.DataFrame, P_lr: np.ndarray, draw_margin: float = 0.0) -> dict:
    """H/D/A served (P) vs the score matrix (Mx) vs the logistic layer (P_lr): do they agree?"""
    Pm = np.stack([(Mx * M.REGION[k]).sum((1, 2)) for k in LABELS], 1)
    lik = np.array([np.unravel_index(m.argmax(), m.shape) for m in Mx])
    lik_res = np.where(lik[:, 0] > lik[:, 1], "H", np.where(lik[:, 0] == lik[:, 1], "D", "A"))
    pred = M.result_label(P, draw_margin)
    y = test.result.to_numpy()
    score = test.home_goals.astype(int).astype(str) + "-" + test.away_goals.astype(int).astype(str)
    lik_str = np.array([f"{i}-{j}" for i, j in lik])
    return {"mean_abs_diff_logistic_vs_poisson": {l: float(np.abs(P_lr[:, k] - Pm[:, k]).mean()) for k, l in enumerate(LABELS)},
            "likeliest_score_is_draw_share": float((lik_res == "D").mean()),
            "likeliest_score_disagrees_with_pred_result_share": float((lik_res != pred).mean()),
            "pred_result_draw_share": float((pred == "D").mean()), "true_draw_share": float((y == "D").mean()),
            "draw_label_precision": float((y[pred == "D"] == "D").mean()) if (pred == "D").any() else float("nan"),
            "max_p_draw": float(P[:, 1].max()),
            "likeliest_score_exact_hit": float((lik_str == score.to_numpy()).mean()),
            "poisson_matrix_log_loss": M.scores(Pm, y)["log_loss"], "logistic_log_loss": M.scores(P_lr, y)["log_loss"]}


def benchmark(P: np.ndarray, test: pd.DataFrame, prior: np.ndarray) -> pd.DataFrame:
    y = test.result.to_numpy()
    odds = test[["odds_home_prob", "odds_draw_prob", "odds_away_prob"]].to_numpy(float)
    ok = np.isfinite(odds).all(1)
    O = odds[ok] / odds[ok].sum(1, keepdims=True)
    # cluster = calendar week of the match (gameweek is empty for 2024/25-2025/26 in features.csv)
    groups = pd.to_datetime(test.date).dt.to_period("W").astype(str).to_numpy()
    rows = []
    for name, Q, k in [("nhà cái (tỉ lệ cược trung bình)", O, ok), ("tần suất H/D/A (M0)", np.tile(prior, (len(y), 1)), np.ones(len(y), bool))]:
        d = row_ll(P[k], y[k]) - row_ll(Q, y[k])
        mean, lo, hi = cluster_ci(d, groups[k])
        rows.append({"so_voi": name, "n": int(k.sum()), "log_loss_model": float(row_ll(P[k], y[k]).mean()),
                     "log_loss_other": float(row_ll(Q, y[k]).mean()), "diff_model_minus_other": mean,
                     "ci_low": lo, "ci_high": hi})
    return pd.DataFrame(rows)


# ---------------------------------------------------------------- 4. improvement experiments (dev decides)
class Weighted(Variant):
    """Variant with sample weights 0.5 ** (age in seasons / half_life), age counted from the newest season."""

    def __init__(self, *a, half_life=None, **k):
        super().__init__(*a, **k)
        self.half_life = half_life

    def fit(self, d):
        if not self.half_life:
            return super().fit(d)
        d = d.copy()
        w = 0.5 ** ((d.ss.max() - d.ss.to_numpy()) / self.half_life)
        d["lam_h"], d["lam_a"] = M.oof_lams(d, self.poi_feats, self.alpha)
        d["lam_diff"] = d.lam_h - d.lam_a
        mk = lambda: M.Pipeline(M.prep() + [("poi", M.PoissonRegressor(alpha=self.alpha, max_iter=3000))])
        self.poisson = (mk().fit(d[self.poi_feats], d.home_goals, poi__sample_weight=w),
                        mk().fit(d[self.poi_feats], d.away_goals, poi__sample_weight=w))
        self.rho = M.fit_rho(d.lam_h, d.lam_a, d.home_goals, d.away_goals)
        self.lr = M.Pipeline(M.prep() + [("lr", M.LogisticRegression(C=self.C, max_iter=5000))])
        self.lr.fit(d[self.lr_feats + ["lam_diff"]], d.result, lr__sample_weight=w)
        return self


def experiments(prod, played: pd.DataFrame, sp: dict) -> pd.DataFrame:
    """Rolling-origin (same seasons as train.py) for the dev number, walk-forward (retrain before every test season)
    for the test number. Probability source x sample weights; the production configuration is marked."""
    v = prod["main"]
    dev_seasons = list(range(M.ROLLING_FROM, sp["dev"][1] + 1))
    test_seasons = sorted(played.ss[played.ss >= sp["test_from"]].unique())
    acc = {}
    for hl in [None, 8]:
        for s_ in dev_seasons + test_seasons:
            tr, va = played[played.ss < s_], played[played.ss == s_]
            P, _, _, _ = Weighted(v.lr_feats, v.poi_feats, v.C, v.alpha, half_life=hl).fit(tr).predict_all(va)
            for src in M.SOURCES:
                acc.setdefault((src, hl), []).append((s_, len(va), row_ll(P[src], va.result).sum(), P[src][:, 0].sum()))
    rows = []
    chosen = getattr(v, "source", "logistic")
    for (src, hl), parts in acc.items():
        d = [x for x in parts if x[0] in dev_seasons]
        t = [x for x in parts if x[0] in test_seasons]
        rows.append({"experiment": "nguồn xác suất × trọng số mẫu",
                     "setting": f"{src}, " + ("trọng số bằng nhau" if hl is None else f"chu kỳ bán rã {hl} mùa")
                                + (" (đang dùng)" if src == chosen and hl is None else ""),
                     "dev_log_loss": sum(x[2] for x in d) / sum(x[1] for x in d),
                     "test_log_loss": sum(x[2] for x in t) / sum(x[1] for x in t),
                     "test_mean_p_home": sum(x[3] for x in t) / sum(x[1] for x in t)})
    rows += xi_ovr_experiment(played, prod)
    out = pd.DataFrame(rows)
    for e, g in out.groupby("experiment", sort=False):
        out.loc[g.index, "chosen_by_dev"] = g.index == g.dev_log_loss.idxmin()
    return out


def xi_ovr_experiment(played: pd.DataFrame, prod) -> list[dict]:
    """Predicted-XI strength (top 11 by earlier start rate, OVR before the match) as a log-odds adjustment of the
    served probabilities: fit on one FPL dev season, measured on the other (cross-fit), then 2022-23 -> test."""
    td = rg.MODELS / "training_data"
    if not (td / "lineup.csv.gz").exists() or not (td / "tactics.csv.gz").exists():
        return []
    lu = pd.read_csv(td / "lineup.csv.gz")
    ta = pd.read_csv(td / "tactics.csv.gz", usecols=["match_id", "club_id", "element", "ovr"])
    d = lu.merge(ta, on=["match_id", "club_id", "element"], how="left")
    d["score"] = d.start_rate5.fillna(d.prev_season_start_rate).fillna(0) + 0.01 * d.prev_start.fillna(0)
    d["rk"] = d.groupby(["match_id", "club_id"]).score.rank(ascending=False, method="first")
    xi = d[d.rk <= 11].groupby(["match_id", "club_id"]).ovr.mean().rename("xi").reset_index()
    v = prod["main"]
    seasons = sorted(played.ss[played.ss >= 2022].unique())
    parts = []
    for s_ in seasons:
        tr, te = played[played.ss < s_], played[played.ss == s_].copy()
        P = Variant(v.lr_feats, v.poi_feats, v.C, v.alpha, getattr(v, "source", "logistic")).fit(tr).predict(te)[0]
        te[["pH", "pD", "pA"]] = P
        parts.append(te)
    t = pd.concat(parts)
    for side in ("home", "away"):
        t = t.merge(xi.rename(columns={"club_id": f"{side}_club_id", "xi": f"{side}_xi"}), on=["match_id", f"{side}_club_id"],
                    how="left")
    t = t.dropna(subset=["home_xi", "away_xi"])
    x = (t.home_xi - t.away_xi).to_numpy()
    x = (x - x[t.ss.to_numpy() <= 2023].mean()) / x[t.ss.to_numpy() <= 2023].std()
    P, y, ss = t[["pH", "pD", "pA"]].to_numpy(), t.result.to_numpy(), t.ss.to_numpy()

    def adj(k, b):
        Z = np.log(P[k]) + np.outer(x[k], [b, 0, -b])
        Z -= Z.max(1, keepdims=True)
        return np.exp(Z) / np.exp(Z).sum(1, keepdims=True)

    def fit_b(k):
        return minimize(lambda b: row_ll(adj(k, b[0]), y[k]).mean(), [0.0]).x[0]

    cross_base, cross_adj = [], []
    for a, c in ((2022, 2023), (2023, 2022)):
        b = fit_b(ss == a)
        cross_base.append(row_ll(P[ss == c], y[ss == c]))
        cross_adj.append(row_ll(adj(ss == c, b), y[ss == c]))
    b = fit_b(ss <= 2023)
    te = ss >= 2024
    return [{"experiment": "sức mạnh đội hình dự kiến (OVR 11 người) điều chỉnh xác suất",
             "setting": "không (đang dùng)", "dev_log_loss": float(np.concatenate(cross_base).mean()),
             "test_log_loss": float(row_ll(P[te], y[te]).mean()), "test_mean_p_home": float(P[te, 0].mean())},
            {"experiment": "sức mạnh đội hình dự kiến (OVR 11 người) điều chỉnh xác suất",
             "setting": f"có (hệ số {b:+.3f} / 1 độ lệch chuẩn)", "dev_log_loss": float(np.concatenate(cross_adj).mean()),
             "test_log_loss": float(row_ll(adj(te, b), y[te]).mean()), "test_mean_p_home": float(adj(te, b)[:, 0].mean())}]


# ---------------------------------------------------------------- 5. error analysis
def error_analysis(P: np.ndarray, test: pd.DataFrame, draw_margin: float) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Where is the model wrong? Biggest surprises, and accuracy / log loss by how lopsided the match looked."""
    y = test.result.to_numpy()
    ll = row_ll(P, y)
    t = test[["date", "home_team", "away_team", "home_goals", "away_goals"]].copy()
    t["p_home"], t["p_draw"], t["p_away"] = P.round(3).T
    t["prob_of_result"] = np.exp(-ll).round(3)
    t["score"] = t.home_goals.astype(int).astype(str) + "-" + t.away_goals.astype(int).astype(str)
    worst = t.assign(ll=ll).sort_values("ll", ascending=False).head(10)
    side, conf = M.favourite(P)
    lab = M.result_label(P, draw_margin)
    groups = pd.cut(conf, [0, 0.45, 0.55, 0.65, 1.0], labels=["cân bằng (< 0,45)", "nhỉnh hơn (0,45–0,55)",
                                                           "rõ hơn (0,55–0,65)", "áp đảo (≥ 0,65)"])
    rows = []
    for g in groups.categories:
        k = np.asarray(groups == g)
        fav_res = np.where(side[k] == "H", "H", "A")
        rows.append({"nhom": g, "n": int(k.sum()), "log_loss": float(ll[k].mean()),
                     "dung_nhan": float((lab[k] == y[k]).mean()), "doi_manh_thang": float((y[k] == fav_res).mean()),
                     "hoa": float((y[k] == "D").mean()), "doi_yeu_thang": float(((y[k] != fav_res) & (y[k] != "D")).mean())})
    return worst, pd.DataFrame(rows)


def make_figures(rel: pd.DataFrame, hz: pd.DataFrame, out_dir) -> list[str]:
    """PNG charts built ONLY from files the web reads (outputs/) and from the evaluation tables: proof that every
    screen can be drawn from the delivered data."""
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        return []
    fig_dir = out_dir / "figures"
    fig_dir.mkdir(parents=True, exist_ok=True)
    made = []
    # 1. reliability diagram of the three classes
    fig, ax = plt.subplots(figsize=(5.5, 5))
    for lab, name in zip(LABELS, ["đội nhà thắng", "hòa", "đội khách thắng"]):
        r = rel[(rel["class"] == lab) & (rel.n >= 20)]
        ax.plot(r.mean_prob, r.observed, "o-", label=name)
    ax.plot([0, 0.9], [0, 0.9], "k--", lw=1, label="hoàn hảo")
    ax.set(xlabel="xác suất mô hình dự báo", ylabel="tần suất thực tế (test 2024/25+)", title="Độ hiệu chỉnh 4a")
    ax.legend(); ax.grid(alpha=.3); fig.tight_layout(); fig.savefig(fig_dir / "4a_hieu_chinh.png", dpi=120); plt.close(fig)
    made.append("4a_hieu_chinh.png")
    # 2. reliability shown next to predictions
    rt = pd.read_csv(rg.MODELS / "selection" / "match_reliability.csv")
    fig, ax = plt.subplots(figsize=(6.5, 4))
    x = np.arange(len(rt))
    ax.bar(x - 0.2, rt.fav_win_rate, 0.4, label="đội được đánh giá cao thắng")
    ax.bar(x + 0.2, rt.fav_not_lose_rate, 0.4, label="... không thua")
    ax.plot(x, rt.mean_confidence, "k_", ms=25, mew=2, label="độ tự tin trung bình")
    ax.set_xticks(x, [f"{a:.2f}–{b:.2f}" for a, b in zip(rt.conf_low, rt.conf_high)], rotation=30)
    ax.set(ylim=(0, 1), ylabel="tỉ lệ", title="Độ tin cậy lịch sử (3.900+ trận ngoài mẫu)")
    ax.legend(fontsize=8); fig.tight_layout(); fig.savefig(fig_dir / "4a_do_tin_cay.png", dpi=120); plt.close(fig)
    made.append("4a_do_tin_cay.png")
    # 3. staleness of a frozen state
    if len(hz):
        fig, ax = plt.subplots(figsize=(6, 3.8))
        ax.errorbar(range(len(hz)), hz["diff"], yerr=[hz["diff"] - hz.ci_low, hz.ci_high - hz["diff"]], fmt="o", capsize=4)
        ax.axhline(0, color="k", lw=1)
        ax.set_xticks(range(len(hz)), hz.horizon)
        ax.set(ylabel="log loss tăng thêm", title="Cặp đấu bất kỳ: dự đoán bằng trạng thái hôm nay")
        ax.grid(alpha=.3); fig.tight_layout(); fig.savefig(fig_dir / "cap_dau_do_cu.png", dpi=120); plt.close(fig)
        made.append("cap_dau_do_cu.png")
    # 4-5. season simulation from outputs/
    sim_f, rp_f = rg.OUTPUTS / "season_simulation.csv", rg.OUTPUTS / "season_rank_probs.csv"
    if sim_f.exists() and rp_f.exists():
        sim = pd.read_csv(sim_f)
        fig, ax = plt.subplots(figsize=(8, 6))
        y_ = np.arange(len(sim))[::-1]
        ax.barh(y_ + 0.27, sim.p_title, 0.27, label="vô địch")
        ax.barh(y_, sim.p_top4, 0.27, label="top 4")
        ax.barh(y_ - 0.27, sim.p_relegation, 0.27, label="xuống hạng")
        ax.set_yticks(y_, [f"{t} ({p} đ)" for t, p in zip(sim.team, sim.points)])
        ax.set(xlim=(0, 1), xlabel="xác suất", title=f"Mô phỏng mùa giải ({int(sim.n_sims.iloc[0]):,} lần), dữ liệu đến {sim.data_as_of.iloc[0]}")
        ax.legend(loc="center right"); fig.tight_layout(); fig.savefig(fig_dir / "mua_giai_xac_suat.png", dpi=120); plt.close(fig)
        rp = pd.read_csv(rp_f).pivot(index="team", columns="rank", values="probability").reindex(sim.team)
        fig, ax = plt.subplots(figsize=(9, 6))
        im = ax.imshow(rp.to_numpy(), cmap="Blues", aspect="auto")
        ax.set_xticks(range(rp.shape[1]), rp.columns); ax.set_yticks(range(len(rp)), rp.index)
        ax.set(xlabel="thứ hạng cuối mùa", title="Phân phối thứ hạng cuối mùa")
        fig.colorbar(im, ax=ax, label="xác suất"); fig.tight_layout(); fig.savefig(fig_dir / "mua_giai_thu_hang.png", dpi=120)
        plt.close(fig)
        made += ["mua_giai_xac_suat.png", "mua_giai_thu_hang.png"]
    bt_f = rg.MODELS / "predictions_test_season.csv"
    if bt_f.exists():
        bt = pd.read_csv(bt_f)
        bt = bt[bt.sigma.eq(bt.sigma.max())]
        g = bt.groupby("cut_round")[["points_mae", "naive_points_mae"]].mean()
        fig, ax = plt.subplots(figsize=(6, 3.8))
        ax.plot(g.index, g.points_mae, "o-", label="mô phỏng")
        ax.plot(g.index, g.naive_points_mae, "s--", label="ngoại suy điểm/trận")
        ax.set(xlabel="số vòng đã đá lúc dự đoán", ylabel="sai số điểm cuối mùa (điểm)",
               title="Kiểm chứng ngược 2024/25–2025/26")
        ax.legend(); ax.grid(alpha=.3); fig.tight_layout(); fig.savefig(fig_dir / "mua_giai_kiem_chung.png", dpi=120)
        plt.close(fig)
        made.append("mua_giai_kiem_chung.png")
    return made


# ---------------------------------------------------------------- report
def fmt(x, n=4):
    return f"{x:.{n}f}".replace(".", ",") if isinstance(x, (float, np.floating)) and np.isfinite(x) else str(x)


def pct(x: float) -> str:
    return f"{x:.1%}".replace(".", ",")


def md_table(df: pd.DataFrame, cols: list[str], names: list[str], n=4) -> str:
    lines = ["| " + " | ".join(names) + " |", "|" + "---|" * len(names)]
    for r in df[cols].itertuples(index=False):
        cells = [fmt(v, n) if isinstance(v, (float, np.floating)) else
                 ("có" if v is True or v is np.True_ else "không" if v is False or v is np.False_ else str(v)) for v in r]
        lines.append("| " + " | ".join(cells) + " |")
    return "\n".join(lines)


def report(res: dict, quick: bool) -> str:
    c, h, rel, seas, ece, coh, bm, ex = (res[k] for k in ["consistency", "horizon", "reliability", "by_season",
                                                            "ece", "coherence", "benchmark", "experiments"])
    now = datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="minutes")
    L = [f"# Kiểm chứng mô-đun 4a cho web (sinh tự động bởi `evaluate_system.py`, {now})", "",
         "Mô hình được đánh giá: mô hình tập test (học train + dev, cùng đầu vào / siêu tham số với bản đang phục vụ). "
         f"Tập test: {res['n_test']} trận từ {res['test_from']}. Bảng số liệu: `models/evaluation/`.", ""]
    L += ["## 1. Cặp đấu bất kỳ có khớp với trận trong lịch?", ""]
    if len(c):
        ok = bool((c.max_abs_prob_diff < 1e-9).all() and c.same_variant.all() and c.same_conclusion.all())
        L += [f"{len(c)} trận có trong lịch được dự đoán lại qua `pairs.py`: chênh xác suất lớn nhất "
              f"{c.max_abs_prob_diff.max():.2e}; cùng mô hình {c.same_variant.mean():.0%}; cùng kết luận "
              f"{c.same_conclusion.mean():.0%}; cùng tỉ số {c.same_score.mean():.0%}. "
              + ("**Khớp hoàn toàn**: bảng cặp đấu dùng đúng đầu vào và quy tắc của dự đoán theo lịch." if ok
                 else "**KHÔNG KHỚP**: xem `pair_consistency.csv` trước khi đưa lên web."), ""]
    else:
        L += ["Không có trận sắp đá trong features.csv nên không so được.", ""]
    L += ["## 2. Dự đoán bằng trạng thái hôm nay cho trận diễn ra sau k ngày", "",
          "Web dự đoán cặp bất kỳ bằng phong độ / Elo / thứ hạng **hiện tại**. Bảng dưới đo trên các mùa test: chốt "
          "dữ liệu ở một mốc, dự đoán mọi trận còn lại của mùa, so với dự đoán bằng dữ liệu đầy đủ đến ngay trước trận. "
          "`chênh` > 0 = kém hơn; khoảng tin cậy 95% bootstrap theo mốc"
          + (" (chế độ --quick: 1 mốc / 4 tuần)." if quick else " (1 mốc / tuần)."), "",
          md_table(h, ["horizon", "rows", "log_loss_exact", "log_loss_frozen", "diff", "ci_low", "ci_high", "accuracy_frozen"],
                   ["Trận cách mốc", "Số dòng", "Log loss (dữ liệu đầy đủ)", "Log loss (trạng thái ở mốc)", "Chênh",
                    "CI thấp", "CI cao", "Tỉ lệ đúng (mốc)"]), ""]
    if len(h):
        worst = h.iloc[-1]
        L += [f"Đọc: với trận trong 1 tuần, trạng thái hiện tại gần như không làm mất gì (chênh {fmt(h.iloc[0]['diff'])}); "
              f"với trận cách {worst.horizon}, log loss tăng {fmt(worst['diff'])} "
              f"(mức này {'nhỏ hơn' if worst['diff'] < res['gap_bookmaker'] else 'tương đương hoặc lớn hơn'} khoảng cách "
              f"tới nhà cái {fmt(res['gap_bookmaker'])}). Web phải ghi \"dữ liệu đến ngày …\" cạnh mọi dự đoán cặp đấu.", ""]
    L += ["## 3. Xác suất trên web có đáng tin không?", "",
          "### 3.1 Độ hiệu chỉnh (dự báo p% thì xảy ra bao nhiêu %)", "",
          md_table(rel, ["class", "bin", "n", "mean_prob", "observed"], ["Lớp", "Khoảng xác suất", "Số trận", "Xác suất TB", "Thực tế"], 3),
          "", "ECE (sai số hiệu chỉnh kỳ vọng, càng nhỏ càng tốt): " +
          ", ".join(f"{k} {fmt(v, 3)}" for k, v in ece.items()), "",
          "### 3.2 Theo mùa: xác suất trung bình so với tần suất thật", "",
          md_table(seas, ["season", "n", "mean_p_H", "freq_H", "mean_p_D", "freq_D", "mean_p_A", "freq_A"],
                   ["Mùa", "Số trận", "P(H) TB", "H thật", "P(D) TB", "D thật", "P(A) TB", "A thật"], 3), "",
          "### 3.3 Trận hòa và tỉ số", "",
          f"- Hòa hiếm khi là kết quả có xác suất cao nhất (P(hòa) cao nhất chỉ {fmt(coh['max_p_draw'], 2)}; hòa thật chiếm "
          f"{pct(coh['true_draw_share'])}). Nhãn `pred_result` vì thế dùng quy tắc chọn trên rolling dev: ghi \"Hòa\" khi xác "
          f"suất thắng của đội mạnh hơn chỉ hơn P(hòa) dưới một khoảng nhỏ (trận cân bằng). Trên test nhãn \"Hòa\" chiếm "
          f"{pct(coh['pred_result_draw_share'])} số trận và đúng {pct(coh['draw_label_precision'])} (nền: "
          f"{pct(coh['true_draw_share'])}): hòa chỉ nhận ra được ở mức \"dễ hòa hơn bình thường\", nên web luôn hiển thị "
          "cả ba xác suất bên cạnh nhãn.",
          f"- Tỉ số có xác suất cao nhất (`likeliest_score`, từ ma trận Poisson) là một tỉ số hòa ở "
          f"{pct(coh['likeliest_score_is_draw_share'])} số trận và khác chiều với `pred_result` ở "
          f"{pct(coh['likeliest_score_disagrees_with_pred_result_share'])} số trận. Vì vậy hệ thống có hai cột: "
          "`pred_home_goals`-`pred_away_goals` (tỉ số có xác suất cao nhất **trong** kết quả được dự đoán, luôn cùng chiều "
          "với xác suất H/D/A) và `likeliest_score` (tỉ số đơn lẻ có xác suất cao nhất). Đoán trúng tỉ số chính xác: "
          f"{pct(coh['likeliest_score_exact_hit'])}.",
          f"- Xác suất H/D/A từ lớp logistic và từ ma trận Poisson lệch nhau trung bình "
          + ", ".join(f"{k} {fmt(v, 3)}" for k, v in coh["mean_abs_diff_logistic_vs_poisson"].items())
          + f" (log loss: logistic {fmt(coh['logistic_log_loss'])}, ma trận Poisson {fmt(coh['poisson_matrix_log_loss'])}). "
          + f"Nguồn xác suất web đang dùng (chọn bằng rolling-origin): **{res['source']}**"
          + (": xác suất H/D/A và tỉ số đến từ cùng một ma trận, nên luôn nhất quán." if res["source"] == "poisson" else "."), "",
          "### 3.4 So với mốc ngoài (chênh log loss mô hình − mốc, bootstrap theo tuần dương lịch)", "",
          md_table(bm, ["so_voi", "n", "log_loss_model", "log_loss_other", "diff_model_minus_other", "ci_low", "ci_high"],
                   ["So với", "Số trận", "Log loss mô hình", "Log loss mốc", "Chênh", "CI thấp", "CI cao"]), "",
          "## 4. Hướng cải thiện đã thử (chọn trên dev, test chỉ để báo cáo)", "",
          "Dev = rolling-origin " + f"{M.ROLLING_FROM}/{str(M.ROLLING_FROM + 1)[-2:]}" + " → mùa dev cuối (mỗi mùa dự đoán bằng mô hình học "
          "trên các mùa trước nó; với OVR: học trên một mùa FPL, đo trên mùa còn lại). Test = học lại trước mỗi mùa test "
          "(walk-forward), giống cách hệ thống được vận hành.", "",
          md_table(ex, ["experiment", "setting", "dev_log_loss", "test_log_loss", "test_mean_p_home", "chosen_by_dev"],
                   ["Thử nghiệm", "Cấu hình", "Log loss dev", "Log loss test", "P(H) TB test", "Dev chọn"]), "",
          "Quy tắc: chỉ áp dụng cấu hình mà **dev** chọn; test chỉ để báo cáo.", "",
          "## 5. Mô hình sai ở đâu", "",
          "### 5.1 Theo mức chênh lệch của trận (nhóm theo độ tự tin của đội được đánh giá cao)", "",
          md_table(res["by_group"], ["nhom", "n", "log_loss", "dung_nhan", "doi_manh_thang", "hoa", "doi_yeu_thang"],
                   ["Nhóm trận", "Số trận", "Log loss", "Nhãn đúng", "Đội mạnh thắng", "Hòa", "Đội yếu thắng"], 3), "",
          "Đọc: phần lớn sai số đến từ các trận cân bằng, nơi chính kết quả thật gần như ngẫu nhiên; ở nhóm áp đảo, đội "
          "yếu chỉ thắng khoảng 1 trận trong 10.", "",
          "### 5.2 Mười trận bất ngờ nhất (xác suất mô hình gán cho kết quả thật thấp nhất)", "",
          md_table(res["worst"], ["date", "home_team", "away_team", "score", "p_home", "p_draw", "p_away", "prob_of_result"],
                   ["Ngày", "Đội nhà", "Đội khách", "Tỉ số", "P(nhà)", "P(hòa)", "P(khách)", "P(kết quả thật)"], 3), "",
          "Các trận này là \"bất ngờ\" theo đúng nghĩa: đội được đánh giá cao rõ rệt thua. Với xác suất được hiệu chỉnh, "
          "khoảng 1 trong 10 trận \"áp đảo\" vẫn kết thúc như vậy; đó không phải lỗi dữ liệu.", "",
          "## 6. Biểu đồ (vẽ hoàn toàn từ file web đọc và bảng kiểm chứng)", "",
          *[f"- `models/figures/{x}`" for x in res["figures"]]]
    return "\n".join(L) + "\n"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--quick", action="store_true")
    args = ap.parse_args()
    gate = rg.load("predict")
    models = joblib.load(rg.MODELS / "models.joblib")
    mf = json.loads((rg.MODELS / "model_features.json").read_text(encoding="utf-8"))
    data = common.load_data()
    sp = gate.splits
    f = data.features
    played = f[f.status.eq("played") & f.result.isin(LABELS)].sort_values("date")
    train_, dev = played[played.ss.between(*sp["train"])], played[played.ss.between(*sp["dev"])]
    test = played[played.ss >= sp["test_from"]].reset_index(drop=True)
    trdev = pd.concat([train_, dev])
    OUT.mkdir(parents=True, exist_ok=True)

    print("[1] cặp đấu bất kỳ so với trận trong lịch")
    cons = pair_consistency(models, data, gate, mf)
    served = Served(models["match"], trdev, mf["modules"]["match"]["features"].get("own_model", {}).get("train_from"))
    P, Mx, _ = served.predict(test)
    print("[3] hiệu chỉnh, trận hòa, tỉ số, mốc ngoài")
    rel, seas, ece = calibration(P, test)
    coh = coherence(P, Mx, test, served.main.predict_all(test)[0]["logistic"], models["match"].get("draw_margin", 0.0))
    prior = trdev.result.value_counts(normalize=True).reindex(LABELS).to_numpy()
    bm = benchmark(P, test, prior)
    print("[4] thử nghiệm cải thiện")
    ex = experiments(models["match"], played, sp)
    worst, by_group = error_analysis(P, test, models["match"].get("draw_margin", 0.0))
    print("[2] độ cũ của trạng thái (dựng lại đặc trưng theo từng mốc)")
    hz, det = staleness(data, served, test, 4 if args.quick else 1)

    cons.to_csv(OUT / "pair_consistency.csv", index=False)
    hz.to_csv(OUT / "pair_staleness.csv", index=False)
    det.to_csv(OUT / "pair_staleness_rows.csv.gz", index=False)
    rel.to_csv(OUT / "calibration_4a.csv", index=False)
    seas.to_csv(OUT / "calibration_4a_by_season.csv", index=False)
    bm.to_csv(OUT / "benchmark_4a.csv", index=False)
    ex.to_csv(OUT / "improvement_experiments.csv", index=False)
    worst.to_csv(OUT / "biggest_surprises.csv", index=False)
    by_group.to_csv(OUT / "by_match_balance.csv", index=False)
    figs = make_figures(rel, hz, rg.MODELS)
    summary = {"n_test": len(test), "test_from": common.label_season(sp["test_from"]), "ece": ece, "coherence": coh,
               "gap_bookmaker": float(bm.diff_model_minus_other.iloc[0]), "quick": args.quick,
               "pairs_consistent": bool(len(cons) and (cons.max_abs_prob_diff < 1e-9).all())}
    (OUT / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    md = report({"consistency": cons, "horizon": hz, "reliability": rel, "by_season": seas, "ece": ece,
                 "coherence": coh, "benchmark": bm, "experiments": ex, "n_test": len(test),
                 "worst": worst, "by_group": by_group, "figures": figs,
                 "source": getattr(models["match"]["main"], "source", "logistic"),
                 "test_from": summary["test_from"], "gap_bookmaker": summary["gap_bookmaker"]}, args.quick)
    (rg.MODELS / "EVALUATION.md").write_text(md, encoding="utf-8")
    print(f"[ok] models/EVALUATION.md, models/evaluation/ ({len(det)} dòng ở mục 2)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
