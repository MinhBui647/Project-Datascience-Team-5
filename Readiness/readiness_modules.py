"""Readiness checks for the system modules that are not match-level predictions.

    strength  1. Sức mạnh thật      which team-level inputs forecast the rest-of-season points (rolling origin + bootstrap)
    style     2. Hồ sơ phong cách   which match statistics describe a stable style beyond strength (Elo)
    schedule  3. Độ khó lịch        does Elo-based fixture difficulty explain points; are future fixtures available
    elo       (shared)              is the Elo expectation calibrated against real results
    lineup    4b. Đội hình dự kiến  is player-level data published in data/clean
    track     5. Bảng kiểm chứng    are there enough resolved predictions to publish a hit rate

Every function returns plain data (DataFrames / dicts / issue dicts); readiness.py routes and reports them.
"""
from __future__ import annotations

import glob
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler


def label_season(year: int) -> str:
    return f"{year}/{str(year + 1)[-2:]}"


def season_start(season: pd.Series) -> pd.Series:
    return season.astype(str).str[:4].astype(int)


def _boot_mean_ci(diff: np.ndarray, clusters: np.ndarray, B: int, seed: int):
    """Paired cluster bootstrap of a mean difference: (mean, ci_low, ci_high)."""
    frame = pd.DataFrame({"d": diff, "c": clusters}).groupby("c").d.agg(["sum", "size"])
    sums, sizes = frame["sum"].to_numpy(), frame["size"].to_numpy()
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, len(sums), size=(B, len(sums)))
    boots = sums[idx].sum(1) / sizes[idx].sum(1)
    lo, hi = np.percentile(boots, [2.5, 97.5])
    return float(diff.mean()), float(lo), float(hi)


# ---------------------------------------------------------------- shared long frame: one row per team per match
def team_matches(m: pd.DataFrame, f: pd.DataFrame, style_bases: list[str]) -> pd.DataFrame:
    """Played matches seen from each team: goals, points, xG, shots, Elo before the match, style statistics."""
    played = m[m.status.eq("played")].merge(f[["match_id", "home_elo", "away_elo"]], on="match_id", how="left")
    parts = []
    for side, opp in (("home", "away"), ("away", "home")):
        g = pd.DataFrame({
            "match_id": played.match_id, "season": played.season, "date": pd.to_datetime(played.date),
            "team": played[f"{side}_team"], "opp": played[f"{opp}_team"], "is_home": side == "home",
            "gf": played[f"{side}_goals"], "ga": played[f"{opp}_goals"],
            "elo": played[f"{side}_elo"], "opp_elo": played[f"{opp}_elo"],
            "xg": played.get(f"{side}_xg"), "xga": played.get(f"{opp}_xg"),
            "fm_xg": played.get(f"{side}_fm_xg"), "fm_xga": played.get(f"{opp}_fm_xg"),
            "sot": played.get(f"{side}_shots_on_target"), "sot_a": played.get(f"{opp}_shots_on_target"),
            "bc": played.get(f"{side}_big_chances"), "bc_a": played.get(f"{opp}_big_chances"),
        })
        for b in style_bases:
            g[f"st_{b}"] = played[f"{side}_{b}"] if f"{side}_{b}" in played else np.nan
        parts.append(g)
    tm = pd.concat(parts, ignore_index=True)
    tm["pts"] = np.select([tm.gf > tm.ga, tm.gf == tm.ga], [3, 1], 0)
    tm["ss"] = season_start(tm.season)
    return tm.sort_values(["team", "date"]).reset_index(drop=True)


# ---------------------------------------------------------------- 1. strength: rest-of-season forecast
def strength_frame(tm: pd.DataFrame, cutoffs: list[int], current_season: str) -> pd.DataFrame:
    """One row per (completed team-season, cutoff): inputs over the first c matches, target = ppg afterwards."""
    rows = []
    for (season, team), g in tm[tm.season.ne(current_season)].groupby(["season", "team"], sort=False):
        g = g.sort_values("date")
        if len(g) < max(cutoffs) + 10:
            continue
        for c in cutoffs:
            a, b = g.iloc[:c], g.iloc[c:]
            per = lambda x, y: (a[x] - a[y]).mean() if a[x].notna().all() and a[y].notna().all() else np.nan
            rows.append({"season": season, "ss": int(a.ss.iloc[0]), "team": team, "cutoff": c,
                         "cluster": f"{season}_{team}",
                         "ppg": a.pts.mean(), "gd_pg": (a.gf - a.ga).mean(),
                         "elo": b.elo.iloc[0] if pd.notna(b.elo.iloc[0]) else np.nan,
                         "xgd_pg": per("xg", "xga"), "fm_xgd_pg": per("fm_xg", "fm_xga"),
                         "sot_diff_pg": per("sot", "sot_a"), "bc_diff_pg": per("bc", "bc_a"),
                         "rest_ppg": b.pts.mean(), "n_rest": len(b)})
    return pd.DataFrame(rows)


def _ridge_rolling(data: pd.DataFrame, feats: list[str], seasons: list[int], alpha: float, min_rows: int):
    """Train on seasons < s, predict season s; returns per-row squared errors (aligned on data index)."""
    out = []
    for s in seasons:
        tr, te = data[data.ss < s], data[data.ss == s]
        if len(te) == 0 or len(tr) < min_rows:
            continue
        sc = StandardScaler().fit(tr[feats])
        model = Ridge(alpha=alpha).fit(sc.transform(tr[feats]), tr.rest_ppg)
        pred = model.predict(sc.transform(te[feats]))
        out.append(pd.DataFrame({"idx": te.index, "se": (te.rest_ppg.to_numpy() - pred) ** 2,
                                 "y": te.rest_ppg.to_numpy(), "cluster": te.cluster.to_numpy()}))
    return pd.concat(out, ignore_index=True) if out else pd.DataFrame(columns=["idx", "se", "y", "cluster"])


def strength_tests(sf: pd.DataFrame, splits: dict, cfg: dict) -> pd.DataFrame:
    """Nested tests: does adding an input to 'ppg so far' lower the out-of-season error on the rest of the season?
    Evaluated on train + dev seasons only (test seasons stay untouched)."""
    sc, rows = cfg["strength"], []
    last_eval = splits["dev"][1]
    for t in sc["tests"]:
        feats_new = list(dict.fromkeys(t["base"] + t["add"]))
        data = sf[sf.ss <= last_eval].dropna(subset=feats_new + ["rest_ppg"])
        seasons_with_data = sorted(data.ss.unique())
        row = {"test_id": t["id"], "name": t["name"], "features": ",".join(t["add"]), "base": ",".join(t["base"])}
        if len(seasons_with_data) < sc["min_seasons_with_data"]:
            rows.append({**row, "note": f"bỏ qua: chỉ có {len(seasons_with_data)} mùa đủ dữ liệu"})
            continue
        eval_seasons = [s for s in seasons_with_data if s >= max(splits["influence_eval_from"], seasons_with_data[0] + 1)]
        l0 = _ridge_rolling(data, t["base"], eval_seasons, sc["ridge_alpha"], sc["min_train_rows"])
        l1 = _ridge_rolling(data, feats_new, eval_seasons, sc["ridge_alpha"], sc["min_train_rows"])
        if l0.empty or l1.empty or len(l0) != len(l1):
            rows.append({**row, "note": "bỏ qua: không đủ dữ liệu huấn luyện cho các mùa đánh giá"})
            continue
        d, lo, hi = _boot_mean_ci(l1.se.to_numpy() - l0.se.to_numpy(), l0.cluster.to_numpy(), cfg["bootstrap_B"], cfg["seed"])
        var = float(np.var(l0.y))
        evs = sorted({int(s) for s in data.loc[l0.idx, "ss"]})
        rows.append({**row, "n_rows": len(l0), "eval_seasons": f"{label_season(evs[0])}-{label_season(evs[-1])}",
                     "r2_base": 1 - l0.se.mean() / var, "r2_new": 1 - l1.se.mean() / var,
                     "delta_mse": d, "ci_low": lo, "ci_high": hi,
                     "outcome": "useful" if hi < 0 else ("weak" if d < 0 else "no_gain"), "note": ""})
        print(f"  {t['id']:3s} {t['name']:28s} R2 {rows[-1]['r2_base']:.3f} -> {rows[-1]['r2_new']:.3f} "
              f"dMSE {d:+.4f} [{lo:+.4f}, {hi:+.4f}]", flush=True)
    return pd.DataFrame(rows)


def strength_registry(tests: pd.DataFrame, cfg: dict, fresh: dict, breaks: dict) -> pd.DataFrame:
    """One row per strength input: approved / conditional / rejected with reasons."""
    sc, rows = cfg["strength"], []
    test_of = {}
    for _, t in tests.iterrows():
        for c in str(t.features).split(","):
            test_of[c] = t
    stale = {s for s, v in (fresh.get("sources") or {}).items() if v.get("stale")}
    for feat, meta in sc["inputs"].items():
        row = {"module": "strength", "target": "rest_ppg", "feature": feat, "label": meta["label"],
               "source": meta["source"], "first_season": meta["first_season"]}
        if feat == "ppg":
            rows.append({**row, "status": "approved", "condition": "đầu vào nền (mốc so sánh)", "reason_codes": "BASE"})
            continue
        t = test_of.get(feat)
        if t is None or pd.isna(t.get("delta_mse")):
            note = t.note if t is not None else "chưa có kiểm định"
            rows.append({**row, "status": "rejected", "condition": note, "reason_codes": "I0"})
            continue
        conds, reasons = [], [t.test_id]
        if t.outcome == "useful":
            status = "approved"
        elif t.outcome == "weak":
            status = "conditional"
            conds.append("khoảng tin cậy chứa 0: chỉ dùng nếu giảm sai số trên dev")
        else:
            rows.append({**row, "status": "rejected", "condition": "không giảm sai số dự báo", "reason_codes": t.test_id,
                         "delta_mse": t.delta_mse, "ci_low": t.ci_low, "ci_high": t.ci_high,
                         "r2_base": t.r2_base, "r2_new": t.r2_new})
            continue
        if meta["first_season"] > "2000/01":
            status = "conditional"
            conds.append(f"train_from>={meta['first_season']}")
            reasons.append("Q1")
        brk = breaks.get({"sot_diff_pg": "shots_on_target", "bc_diff_pg": "big_chances"}.get(feat, ""), "")
        if brk:
            status = "conditional"
            conds.append(f"train_from>={brk} (nguồn đổi cách đo)")
            reasons.append("S3")
        if meta["source"] in stale:
            status = "conditional"
            conds.append(f"source_fresh({meta['source']})")
            reasons.append("Q6")
        rows.append({**row, "status": status, "condition": "; ".join(conds), "reason_codes": ";".join(reasons),
                     "delta_mse": t.delta_mse, "ci_low": t.ci_low, "ci_high": t.ci_high,
                     "r2_base": t.r2_base, "r2_new": t.r2_new})
    return pd.DataFrame(rows)


def strength_module(reg: pd.DataFrame) -> dict:
    usable = reg[reg.status.isin(["approved", "conditional"]) & reg.feature.ne("ppg")]
    fresh_ok = usable[~usable.condition.fillna("").str.contains("source_fresh")]
    useful = fresh_ok[fresh_ok.reason_codes.str.split(";").str[0].map(lambda c: c.startswith("P"))]
    if useful.empty and usable.empty:
        return {"status": "NOT_READY", "reasons": ["không có đầu vào nào ngoài điểm/trận giảm được sai số dự báo"],
                "features": ["ppg"]}
    # approved inputs first (usable on every season), then conditional ones; inside each group the largest gain first
    best = (fresh_ok if not fresh_ok.empty else usable).assign(_c=lambda d: d.status.ne("approved")) \
        .sort_values(["_c", "delta_mse"]).drop(columns="_c")
    conds = []
    if fresh_ok.empty:
        conds.append("đầu vào tốt nhất phụ thuộc nguồn đang cũ")
    if (best.status == "conditional").any():
        conds.append("một số đầu vào chỉ dùng từ mùa có dữ liệu (train_from)")
    status = "READY" if not conds else "READY_WITH_CONDITIONS"
    return {"status": status, "reasons": conds, "features": ["ppg"] + best.feature.tolist(),
            "recommended": ["ppg"] + best.feature.head(2).tolist()}


# ---------------------------------------------------------------- 2. style: stable style beyond strength
def style_checks(tm: pd.DataFrame, cfg: dict, current_season: str, breaks: dict) -> tuple[pd.DataFrame, dict]:
    sc = cfg["style"]
    done = tm[tm.season.ne(current_season)]
    rows, residuals = [], {}
    for b in sc["candidates"]:
        col = f"st_{b}"
        cov = done.groupby("season")[col].apply(lambda v: v.notna().mean())
        dense = sorted(cov[cov >= 1 - cfg["dense_season_missing"]].index)
        row = {"module": "style", "target": "style", "feature": b, "first_dense_season": dense[0] if dense else "",
               "n_dense_seasons": len(dense)}
        ts = done[done.season.isin(dense)].groupby(["season", "team"]).agg(v=(col, "mean"), elo=("elo", "mean")).dropna()
        row["n_team_seasons"] = len(ts)
        if len(ts) < sc["min_team_seasons"]:
            rows.append({**row, "status": "rejected", "condition": f"chỉ {len(ts)} mùa giải của các đội đủ dữ liệu",
                         "reason_codes": "Q5"})
            continue
        X = np.c_[np.ones(len(ts)), ts.elo]
        coef = np.linalg.lstsq(X, ts.v, rcond=None)[0]
        resid = ts.v - X @ coef
        r2 = 1 - (resid ** 2).sum() / ((ts.v - ts.v.mean()) ** 2).sum()
        rz = (resid - resid.mean()) / resid.std()
        residuals[b] = rz
        r = rz.reset_index()
        r["ss"] = season_start(r.season)
        nxt = r.assign(ss=r.ss - 1).rename(columns={0: "next", "v": "next"})
        pairs = r.merge(nxt[["team", "ss", "next"]], on=["team", "ss"])
        cur = pairs.columns[2]
        persistence = float(pairs[cur].corr(pairs["next"])) if len(pairs) > 20 else np.nan
        row.update(elo_r2=round(float(r2), 3), persistence=round(persistence, 3), n_pairs=len(pairs))
        conds, reasons, status = [], [], "approved"
        if pd.isna(persistence) or persistence < sc["persistence_min"]:
            status, reasons = "rejected", ["ST1"]
            conds.append(f"không ổn định giữa các mùa (tương quan phần dư mùa này - mùa sau = {persistence:.2f}): "
                         f"giống nhiễu hơn là phong cách")
        else:
            if r2 >= sc["strength_proxy_r2"]:
                conds.append(f"chủ yếu đo sức mạnh (Elo giải thích {r2:.0%}): chỉ dùng phần dư sau khi trừ Elo")
                reasons.append("SP")
            brk = breaks.get(b, "")
            if brk and brk > (dense[0] if dense else ""):
                status = "conditional"
                conds.append(f"train_from>={brk} (nguồn đổi cách đo)")
                reasons.append("S3")
        rows.append({**row, "status": status, "condition": "; ".join(conds), "reason_codes": ";".join(reasons) or "OK"})
    reg = pd.DataFrame(rows)
    # R1 on residuals: near copies -> keep the earlier candidate
    kept = [b for b in reg[reg.status.isin(["approved", "conditional"])].feature if b in residuals]
    if len(kept) > 1:
        R = pd.concat({b: residuals[b] for b in kept}, axis=1).dropna()
        rho = R.corr(method="spearman").abs()
        for i, b in enumerate(kept):
            twins = [a for a in kept[:i] if rho.loc[a, b] >= cfg["redundancy_rho"] and
                     reg.loc[reg.feature.eq(a), "status"].iloc[0] in ("approved", "conditional")]
            if twins:
                k = reg.feature.eq(b)
                reg.loc[k, "status"] = "rejected"
                reg.loc[k, "condition"] = f"phần dư gần trùng {twins[0]} (|rho| = {rho.loc[twins[0], b]:.2f})"
                reg.loc[k, "reason_codes"] = "R1"
    axes = style_axes(reg, residuals, sc)
    return reg, axes


def style_axes(reg: pd.DataFrame, residuals: dict, sc: dict) -> dict:
    use = [b for b in reg[reg.status.isin(["approved", "conditional"])].feature if b in residuals]
    if len(use) < 2:
        return {"features": use, "axes": [], "stability": np.nan}
    R = pd.concat({b: residuals[b] for b in use}, axis=1).dropna()
    Z = ((R - R.mean()) / R.std()).to_numpy()
    U, S, Vt = np.linalg.svd(Z, full_matrices=False)
    ev = S ** 2 / (S ** 2).sum()
    n = min(sc["n_axes"], len(use))
    axes = [{"axis": i + 1, "explained": round(float(ev[i]), 3),
             "top": [(use[j], round(float(Vt[i, j]), 2)) for j in np.argsort(-np.abs(Vt[i]))[:5]]} for i in range(n)]
    # stability: axes learnt on even vs odd seasons must point the same way
    ss = season_start(R.index.get_level_values(0).to_series()).to_numpy()
    halves = [Z[ss % 2 == 0], Z[ss % 2 == 1]]
    stab = []
    if min(len(h) for h in halves) > 30:
        V = [np.linalg.svd(h - h.mean(0), full_matrices=False)[2] for h in halves]
        for i in range(min(2, n)):
            stab.append(abs(float(V[0][i] @ V[1][i])))
    return {"features": use, "axes": axes, "stability": round(float(np.mean(stab)), 3) if stab else np.nan,
            "stability_by_axis": [round(x, 3) for x in stab], "n_team_seasons": len(R)}


def style_module(reg: pd.DataFrame, axes: dict, sc: dict) -> dict:
    use = reg[reg.status.isin(["approved", "conditional"])].feature.tolist()
    if len(use) < sc["min_approved"]:
        return {"status": "NOT_READY", "reasons": [f"chỉ {len(use)} chỉ số đạt (cần {sc['min_approved']})"], "features": use}
    conds = []
    # judged axis by axis: averaging a stable axis with an unstable one says nothing about either
    # (Training_ML_Hethong/m2_style.py applies the same per-axis rule: usable_axes)
    by_axis = axes.get("stability_by_axis") or []
    usable = [i + 1 for i, s in enumerate(by_axis) if s >= sc["axis_stability_min"]]
    shown = ", ".join(f"trục {i + 1}: {s}" for i, s in enumerate(by_axis))
    if not usable:
        conds.append(f"không trục phong cách nào ổn định giữa hai nửa dữ liệu ({shown or 'không đo được'}; "
                     f"ngưỡng {sc['axis_stability_min']}): chỉ hiển thị từng chỉ số, chưa hiển thị trục")
    elif len(usable) < len(by_axis):
        conds.append(f"chỉ {', '.join(f'trục {i}' for i in usable)} ổn định giữa hai nửa dữ liệu ({shown}; ngưỡng "
                     f"{sc['axis_stability_min']}): web chỉ hiển thị {'các trục' if len(usable) > 1 else 'trục'} đó "
                     f"và từng chỉ số")
    if (reg.status == "conditional").any():
        conds.append("một số chỉ số chỉ dùng từ mùa đổi cách đo")
    return {"status": "READY" if not conds else "READY_WITH_CONDITIONS", "reasons": conds, "features": use}


# ---------------------------------------------------------------- 3. schedule difficulty
def schedule_checks(tm: pd.DataFrame, m: pd.DataFrame, f: pd.DataFrame, splits: dict, cfg: dict) -> tuple[dict, list[dict]]:
    sc, issues = cfg["schedule"], []
    h, adv = sc["horizon"], sc["home_adv_elo"]
    data = tm[(tm.ss <= splits["dev"][1])].dropna(subset=["elo", "opp_elo"])
    rows = []
    for (season, team), g in data.groupby(["season", "team"], sort=False):
        g = g.sort_values("date")
        for i in range(h, len(g) - h + 1, h):
            w = g.iloc[i:i + h]
            diff = (w.opp_elo + np.where(w.is_home, -adv, adv)).mean()
            rows.append({"cluster": f"{season}_{team}", "own": g.elo.iloc[i], "difficulty": diff, "points": w.pts.sum()})
    W = pd.DataFrame(rows)
    ev = {"n_windows": len(W), "horizon": h}
    if len(W) < sc["min_windows"]:
        return {"status": "NOT_READY", "reasons": [f"chỉ {len(W)} chuỗi {h} trận có Elo"], "evidence": ev}, issues

    def partial(frame):
        A = np.c_[np.ones(len(frame)), frame.own]
        r1 = frame.points - A @ np.linalg.lstsq(A, frame.points, rcond=None)[0]
        r2 = frame.difficulty - A @ np.linalg.lstsq(A, frame.difficulty, rcond=None)[0]
        return float(np.corrcoef(r1, r2)[0, 1]), r2

    pc, resid = partial(W)
    q = np.quantile(resid, [0.2, 0.8])
    clusters = W.cluster.unique()
    rng = np.random.default_rng(cfg["seed"])
    by = {c: g for c, g in W.groupby("cluster")}
    boots = []
    for _ in range(min(cfg["bootstrap_B"], 500)):
        pick = rng.choice(clusters, len(clusters))
        boots.append(partial(pd.concat([by[c] for c in pick]))[0])
    lo, hi = np.percentile(boots, [2.5, 97.5])
    ev.update(partial_corr=round(pc, 3), ci_low=round(float(lo), 3), ci_high=round(float(hi), 3),
              points_easiest20=round(float(W.points[resid <= q[0]].mean()), 2),
              points_hardest20=round(float(W.points[resid >= q[1]].mean()), 2))
    reasons, status = [], "READY"
    if hi >= 0:
        return {"status": "NOT_READY", "reasons": ["độ khó lịch không liên quan rõ tới số điểm (khoảng tin cậy chứa 0)"],
                "evidence": ev}, issues
    up = m[m.status.eq("upcoming")]
    per_team = pd.concat([up.home_team, up.away_team]).value_counts()
    teams = pd.concat([m[m.season.eq(m.season.max())].home_team, m[m.season.eq(m.season.max())].away_team]).unique()
    counts = per_team.reindex(teams).fillna(0)
    min_up = int(counts.min()) if len(teams) else 0
    ev.update(min_upcoming_per_team=min_up, max_upcoming_per_team=int(counts.max()) if len(teams) else 0,
              teams_with_upcoming=int((counts > 0).sum()), teams=len(teams))
    if len(up) == 0:
        status = "NOT_READY"
        reasons.append("không có trận sắp đá trong dữ liệu (U1)")
    elif min_up < h:
        status = "READY_WITH_CONDITIONS"
        reasons.append(f"dữ liệu mới có lịch của {ev['teams_with_upcoming']}/{ev['teams']} đội, mỗi đội tối đa "
                       f"{ev['max_upcoming_per_team']} trận sắp đá (cần {h}): chưa tính được độ khó {h} trận tới")
        issues.append({"code": "SC1", "detail": f"matches.csv có {len(up)} trận sắp đá: {ev['teams_with_upcoming']}/"
                                                f"{ev['teams']} đội có lịch, mỗi đội tối đa {ev['max_upcoming_per_team']} "
                                                f"trận; cần {h} trận tới cho mọi đội",
                       "evidence": f"độ khó lịch đã được kiểm chứng: tương quan riêng phần {pc:.2f} "
                                   f"[{lo:.2f}; {hi:.2f}]; cùng sức mạnh, lịch dễ nhất 20% được "
                                   f"{ev['points_easiest20']} điểm/{h} trận, khó nhất 20% được {ev['points_hardest20']}"})
    return {"status": status, "reasons": reasons, "evidence": ev, "features": ["home_elo", "away_elo", "status"]}, issues


# ---------------------------------------------------------------- Elo calibration (shared by modules 1, 3, 4a)
def elo_calibration(trdev: pd.DataFrame, cfg: dict) -> tuple[dict, list[dict]]:
    ec = cfg["elo_check"]
    d = trdev.dropna(subset=["elo_home_win_prob"])
    score = d.result.map({"H": 1.0, "D": 0.5, "A": 0.0})
    bins = pd.qcut(d.elo_home_win_prob, ec["bins"], duplicates="drop")
    g = pd.DataFrame({"exp": d.elo_home_win_prob, "act": score, "b": bins}).groupby("b", observed=True)
    tab = g.agg(n=("exp", "size"), expected=("exp", "mean"), actual=("act", "mean"))
    tab = tab[tab.n >= ec["min_bin_rows"]]
    tab["gap"] = tab.actual - tab.expected
    worst = tab.gap.abs().idxmax()
    ev = {"overall_expected": round(float(d.elo_home_win_prob.mean()), 4), "overall_actual": round(float(score.mean()), 4),
          "max_gap": round(float(tab.gap.abs().max()), 4),
          "worst_bin": f"kỳ vọng {tab.loc[worst, 'expected']:.3f} -> thực tế {tab.loc[worst, 'actual']:.3f}",
          "bins": [{"expected": round(float(r.expected), 3), "actual": round(float(r.actual), 3), "n": int(r.n)}
                   for r in tab.itertuples()]}
    issues = []
    if ev["max_gap"] > ec["max_gap_warn"]:
        issues.append({"code": "E1", "detail": f"kỳ vọng Elo lệch kết quả thật tới {ev['max_gap']:.3f} điểm kết quả "
                                               f"({ev['worst_bin']}); toàn bộ: kỳ vọng {ev['overall_expected']:.3f}, "
                                               f"thực tế {ev['overall_actual']:.3f}",
                       "evidence": "bảng elo_calibration trong readiness_report.json"})
    return ev, issues


# ---------------------------------------------------------------- 4b. lineup data
def lineup_checks(data_dir: Path, project: Path, cfg: dict) -> tuple[dict, list[dict]]:
    lc, issues = cfg["lineup"], []
    clean = data_dir / lc["clean_file"]
    raw = sorted(glob.glob(str(project / lc["raw_dir"] / lc["raw_pattern"])))
    seasons_ok = []
    for p in raw:
        head = pd.read_csv(p, nrows=1, encoding="utf-8", encoding_errors="replace")
        if {"starts", "minutes", "element"} <= set(head.columns):
            seasons_ok.append(Path(p).stem.split("_", 3)[-1].replace("_", "/"))
    ev = {"clean_file": lc["clean_file"], "clean_exists": clean.exists(), "raw_files": len(raw),
          "raw_seasons_with_starts": seasons_ok}
    if clean.exists():
        cols = set(pd.read_csv(clean, nrows=1).columns)
        miss = [c for c in lc["needed_columns"] if c not in cols]
        if not miss:
            return {"status": "READY", "reasons": [], "evidence": ev, "features": lc["needed_columns"]}, issues
        issues.append({"code": "L1", "detail": f"{lc['clean_file']} thiếu cột {miss}", "evidence": str(ev)})
        return {"status": "NOT_READY", "reasons": [f"thiếu cột {miss}"], "evidence": ev}, issues
    if len(seasons_ok) < 2:
        issues.append({"code": "L2", "detail": f"chỉ có {len(seasons_ok)} mùa dữ liệu thô có cột starts/minutes "
                                               f"trong {lc['raw_dir']}", "evidence": str(seasons_ok)})
    issues.append({"code": "L1", "detail": f"chưa có data/clean/{lc['clean_file']}: dữ liệu ra sân từng cầu thủ chưa đi qua "
                                           f"pipeline và chưa được kiểm định",
                   "evidence": f"dữ liệu thô sẵn có: {len(raw)} file; các mùa có cột starts: {', '.join(seasons_ok) or 'không'}"})
    return {"status": "NOT_READY", "reasons": ["dữ liệu cầu thủ chưa có trong data/clean (L1)"], "evidence": ev}, issues


# ---------------------------------------------------------------- 5. track record
def track_checks(project: Path, m: pd.DataFrame, cfg: dict) -> tuple[dict, list[dict]]:
    tc = cfg["track"]
    hist = project / tc["history_file"]
    if not hist.exists():
        return ({"status": "NOT_READY", "reasons": ["chưa có lịch sử dự đoán"], "evidence": {"resolved": 0}},
                [{"code": "K1", "detail": f"chưa có {tc['history_file']}", "evidence": ""}])
    h = pd.read_csv(hist).drop_duplicates("match_id", keep="last")
    res = m[m.status.eq("played")][["match_id", "result"]]
    j = h.merge(res, on="match_id")
    ev = {"predictions": len(h), "resolved": len(j), "min_resolved": tc["min_resolved"]}
    if len(j) < tc["min_resolved"]:
        return ({"status": "READY_WITH_CONDITIONS",
                 "reasons": [f"mới có {len(j)} dự đoán đã có kết quả (cần {tc['min_resolved']}): chưa công bố tỉ lệ đúng"],
                 "evidence": ev},
                [{"code": "K1", "severity": "INFO",
                  "detail": f"{len(j)}/{tc['min_resolved']} dự đoán đã có kết quả", "evidence": str(ev)}])
    return {"status": "READY", "reasons": [], "evidence": ev}, []
