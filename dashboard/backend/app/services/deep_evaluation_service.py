"""Deep Model Evaluation: Sliced Performance, Out-of-Sample Entropy Selective Prediction,
Draw Threshold & Temperature Scaling, Bootstrap Significance Tests, and Concept Drift."""
from __future__ import annotations

import threading
from typing import Any

import numpy as np
import pandas as pd
from scipy.optimize import minimize_scalar
from sklearn.metrics import accuracy_score, log_loss, precision_recall_fscore_support

from ..core.store import DataStore, clean_float
from ..schemas.models import (
    DeepEvaluationResponse,
    DrawTuningRow,
    PostProcessingRow,
    SeasonBoundary,
    SignificanceTestRow,
    SlicedEvalRow,
    TemporalDriftPoint,
    UncertaintyRow,
)

CLASSES = ("H", "D", "A")
LABEL_TO_IDX = {"H": 0, "D": 1, "A": 2}
COVERAGES = (100, 90, 80, 70, 60, 50)
W_DRAW_GRID = np.round(np.linspace(1.0, 2.5, 31), 2)
EXPLORATORY_W_GRID = (1.0, 1.35, 1.5, 1.7, 2.0)
BOOT_ITERATIONS = 2000
BOOT_SEED = 42

BIG_6_TEAMS = frozenset(
    {
        "Arsenal",
        "Chelsea",
        "Liverpool",
        "Manchester City",
        "Manchester United",
        "Tottenham",
    }
)
FALLBACK_PROMOTED_TEAMS = frozenset(
    {
        "Ipswich",
        "Leicester",
        "Southampton",
        "Leeds",
        "Burnley",
        "Luton",
        "Sheffield United",
    }
)

PHASE_ORDER = (
    "Đầu mùa (Vòng 1–8)",
    "Giữa mùa (Vòng 9–28)",
    "Cuối mùa (Vòng 29–38)",
)
TIER_ORDER = (
    "Có mặt nhóm Big 6",
    "Có mặt Tân binh thăng hạng",
    "Các đội tầm trung (Mid-table vs Mid-table)",
)

_CACHE_LOCK = threading.Lock()
_CACHED_VERSION: str | None = None
_CACHED_RESPONSE: DeepEvaluationResponse | None = None


def _safe_float(val: Any, digits: int = 4, default: float = 0.0) -> float:
    cleaned = clean_float(val, digits)
    return default if cleaned is None else cleaned


def _prepare_eval_df(store: DataStore) -> tuple[pd.DataFrame, np.ndarray, np.ndarray]:
    """Clean, sort chronologically, join gameweek, and compute per-match metrics."""
    if store.predictions_test.empty:
        return pd.DataFrame(), np.empty((0, 3), dtype=float), np.empty((0,), dtype=int)

    df = store.predictions_test.copy()
    required_cols = {"match_id", "season", "date", "home_team", "away_team", "p_home", "p_draw", "p_away", "pred_result", "true_result"}
    if not required_cols.issubset(df.columns):
        return pd.DataFrame(), np.empty((0, 3), dtype=float), np.empty((0,), dtype=int)

    valid_mask = df["true_result"].isin(CLASSES) & df["pred_result"].isin(CLASSES)
    for col in ("p_home", "p_draw", "p_away"):
        df[col] = pd.to_numeric(df[col], errors="coerce")
        valid_mask &= np.isfinite(df[col]) & df[col].between(0.0, 1.0)
    df = df[valid_mask].copy()
    if df.empty:
        return pd.DataFrame(), np.empty((0, 3), dtype=float), np.empty((0,), dtype=int)

    dt = pd.to_datetime(df["date"], errors="coerce")
    df["_dt_sort"] = dt
    df["date"] = np.where(dt.notna(), dt.dt.strftime("%Y-%m-%d"), df["date"].astype(str))
    df = df.sort_values(["_dt_sort", "match_id"], na_position="last").drop(columns=["_dt_sort"]).reset_index(drop=True)

    # Join gameweek cleanly from store.matches by match_id, fallback to per-season index // 10 + 1
    gw_series = (
        pd.to_numeric(df["gameweek"], errors="coerce")
        if "gameweek" in df.columns
        else pd.Series(np.nan, index=df.index, dtype=float)
    )
    if not store.matches.empty and {"match_id", "gameweek"}.issubset(store.matches.columns):
        matches_gw = store.matches[["match_id", "gameweek"]].copy()
        matches_gw["gameweek"] = pd.to_numeric(matches_gw["gameweek"], errors="coerce")
        matches_gw = matches_gw.dropna(subset=["match_id", "gameweek"]).drop_duplicates("match_id")
        if not matches_gw.empty:
            gw_map = matches_gw.set_index("match_id")["gameweek"]
            mapped_gw = df["match_id"].map(gw_map)
            gw_series = mapped_gw.combine_first(gw_series)

    per_season_idx = df.groupby("season", sort=False).cumcount()
    fallback_gw = (per_season_idx // 10) + 1
    gw_filled = gw_series.where(gw_series.notna() & (gw_series > 0), fallback_gw).astype(int)
    df["gameweek_resolved"] = gw_filled

    df["phase"] = np.where(
        gw_filled <= 8,
        PHASE_ORDER[0],
        np.where(gw_filled <= 28, PHASE_ORDER[1], PHASE_ORDER[2]),
    )

    # Normalize probabilities safely row-wise
    probs = df[["p_home", "p_draw", "p_away"]].to_numpy(dtype=float)
    probs = np.clip(probs, 0.0, None)
    row_sums = probs.sum(axis=1, keepdims=True)
    zero_rows = row_sums[:, 0] <= 0.0
    if np.any(zero_rows):
        probs[zero_rows] = 1.0 / 3.0
        row_sums = probs.sum(axis=1, keepdims=True)
    probs = probs / row_sums

    y_true_idx = np.array([LABEL_TO_IDX[r] for r in df["true_result"]], dtype=int)
    p_true = probs[np.arange(len(df)), y_true_idx]
    df["log_loss_match"] = -np.log(np.clip(p_true, 1e-15, 1.0))
    df["is_correct"] = (df["pred_result"] == df["true_result"]).astype(int)

    y_onehot = np.eye(3, dtype=float)[y_true_idx]
    cp = np.cumsum(probs, axis=1)[:, :2]
    cy = np.cumsum(y_onehot, axis=1)[:, :2]
    df["rps"] = np.mean((cp - cy) ** 2, axis=1)
    df["entropy"] = -np.sum(probs * np.log(np.clip(probs, 1e-15, 1.0)), axis=1)

    return df, probs, y_true_idx


def _build_promoted_map(store: DataStore, test_seasons: list[str]) -> dict[str, set[str]]:
    """Compute newly promoted clubs dynamically for each test season vs its prior season."""
    all_seasons_asc = sorted(store.season_teams.keys())
    season_pos = {s: idx for idx, s in enumerate(all_seasons_asc)}
    promoted_map: dict[str, set[str]] = {}
    for s in test_seasons:
        pos = season_pos.get(s)
        if pos is not None and pos > 0:
            prev_s = all_seasons_asc[pos - 1]
            cur_teams = set(store.season_teams.get(s, []))
            prev_teams = set(store.season_teams.get(prev_s, []))
            promoted_map[s] = cur_teams - prev_teams
        else:
            promoted_map[s] = set(FALLBACK_PROMOTED_TEAMS)
    return promoted_map


def _build_sliced_evaluation(
    df: pd.DataFrame, store: DataStore, test_seasons: list[str]
) -> tuple[list[SlicedEvalRow], list[SlicedEvalRow]]:
    """Compute sliced evaluation by season phase and team tier with dynamic Vietnamese notes."""
    promoted_map = _build_promoted_map(store, test_seasons)

    def _assign_tier(row_season: str, home: str, away: str) -> str:
        promo_set = promoted_map.get(row_season, set())
        if home in promo_set or away in promo_set:
            return TIER_ORDER[1]
        if home in BIG_6_TEAMS or away in BIG_6_TEAMS:
            return TIER_ORDER[0]
        return TIER_ORDER[2]

    df["team_tier"] = [
        _assign_tier(str(s), str(h), str(a))
        for s, h, a in zip(df["season"], df["home_team"], df["away_team"])
    ]

    # Phase slices
    phase_stats: list[tuple[str, int, float, float, float]] = []
    for label in PHASE_ORDER:
        sub = df[df["phase"] == label]
        n = len(sub)
        ll = float(sub["log_loss_match"].mean()) if n > 0 else 0.0
        rps = float(sub["rps"].mean()) if n > 0 else 0.0
        acc = float(sub["is_correct"].mean()) if n > 0 else 0.0
        phase_stats.append((label, n, ll, rps, acc))

    non_empty_phases = [item for item in phase_stats if item[1] > 0]
    best_phase_acc = max(non_empty_phases, key=lambda x: x[4])[0] if non_empty_phases else ""
    worst_phase_ll = max(non_empty_phases, key=lambda x: x[2])[0] if non_empty_phases else ""

    sliced_by_phase: list[SlicedEvalRow] = []
    for label, n, ll, rps, acc in phase_stats:
        if n == 0:
            note = "Chưa có dữ liệu trong giai đoạn này"
        elif label == best_phase_acc:
            note = f"Hiệu năng tốt nhất (Acc = {acc * 100:.1f}%, LL = {ll:.4f})"
        elif label == worst_phase_ll:
            note = f"Khó đoán nhất, Log Loss cao nhất ({ll:.4f}, Acc = {acc * 100:.1f}%)"
        else:
            note = f"Biến động trung bình (Acc = {acc * 100:.1f}%, LL = {ll:.4f})"
        sliced_by_phase.append(
            SlicedEvalRow(
                group="Giai đoạn mùa giải",
                label=label,
                n=n,
                log_loss=_safe_float(ll, 4),
                rps=_safe_float(rps, 4),
                accuracy=_safe_float(acc, 4),
                note=note,
            )
        )

    # Team tier slices
    tier_stats: list[tuple[str, int, float, float, float]] = []
    for label in TIER_ORDER:
        sub = df[df["team_tier"] == label]
        n = len(sub)
        ll = float(sub["log_loss_match"].mean()) if n > 0 else 0.0
        rps = float(sub["rps"].mean()) if n > 0 else 0.0
        acc = float(sub["is_correct"].mean()) if n > 0 else 0.0
        tier_stats.append((label, n, ll, rps, acc))

    non_empty_tiers = [item for item in tier_stats if item[1] > 0]
    best_tier_acc = max(non_empty_tiers, key=lambda x: x[4])[0] if non_empty_tiers else ""
    worst_tier_acc = min(non_empty_tiers, key=lambda x: x[4])[0] if non_empty_tiers else ""

    sliced_by_tier: list[SlicedEvalRow] = []
    for label, n, ll, rps, acc in tier_stats:
        if n == 0:
            note = "Chưa có dữ liệu cho nhóm đội bóng này"
        elif label == best_tier_acc:
            note = f"Dễ dự đoán nhất (Acc = {acc * 100:.1f}%, LL = {ll:.4f})"
        elif label == worst_tier_acc:
            note = f"Khó đoán nhất (Acc = {acc * 100:.1f}%, LL = {ll:.4f})"
        elif "Big 6" in label:
            note = f"Chênh lệch thực lực rõ rệt (Acc = {acc * 100:.1f}%, LL = {ll:.4f})"
        else:
            note = f"Cân bằng tương đối (Acc = {acc * 100:.1f}%, LL = {ll:.4f})"
        sliced_by_tier.append(
            SlicedEvalRow(
                group="Nhóm đội bóng",
                label=label,
                n=n,
                log_loss=_safe_float(ll, 4),
                rps=_safe_float(rps, 4),
                accuracy=_safe_float(acc, 4),
                note=note,
            )
        )

    return sliced_by_phase, sliced_by_tier


def _build_uncertainty_rows(
    df_val: pd.DataFrame,
    df_holdout: pd.DataFrame,
    df_all: pd.DataFrame,
    rng: np.random.Generator,
) -> tuple[list[UncertaintyRow], list[UncertaintyRow]]:
    """Compute Out-of-Sample (val -> holdout with Bootstrap CI) and In-Sample selective prediction."""
    uncertainty_oos: list[UncertaintyRow] = []
    n_val = len(df_val)
    n_holdout = len(df_holdout)

    if n_val > 0 and n_holdout > 0:
        val_entropy = df_val["entropy"].to_numpy(dtype=float)
        holdout_entropy = df_holdout["entropy"].to_numpy(dtype=float)
        holdout_acc = df_holdout["is_correct"].to_numpy(dtype=float)
        holdout_ll = df_holdout["log_loss_match"].to_numpy(dtype=float)
        holdout_rps = df_holdout["rps"].to_numpy(dtype=float)

        for cov in COVERAGES:
            tau_cutoff = np.inf if cov == 100 else float(np.percentile(val_entropy, cov))
            tau_display = float(val_entropy.max()) if cov == 100 else tau_cutoff
            mask = holdout_entropy <= tau_cutoff
            n_kept = int(mask.sum())
            n_abstained = n_holdout - n_kept
            actual_cov_pct = (n_kept / n_holdout) * 100.0

            if n_kept > 0:
                acc_sub = holdout_acc[mask]
                ll_sub = holdout_ll[mask]
                rps_sub = holdout_rps[mask]
                acc_mean = float(acc_sub.mean())
                ll_mean = float(ll_sub.mean())
                rps_mean = float(rps_sub.mean())

                if n_kept == 1:
                    acc_lo = acc_hi = acc_mean
                    ll_lo = ll_hi = ll_mean
                else:
                    boot_idx = rng.integers(0, n_kept, size=(BOOT_ITERATIONS, n_kept))
                    boot_accs = acc_sub[boot_idx].mean(axis=1)
                    boot_lls = ll_sub[boot_idx].mean(axis=1)
                    acc_lo, acc_hi = np.percentile(boot_accs, [2.5, 97.5])
                    ll_lo, ll_hi = np.percentile(boot_lls, [2.5, 97.5])

                uncertainty_oos.append(
                    UncertaintyRow(
                        mode="oos",
                        target_coverage=cov,
                        tau=clean_float(tau_display, 4),
                        actual_coverage_pct=_safe_float(actual_cov_pct, 2),
                        n_predicted=n_kept,
                        n_abstained=n_abstained,
                        accuracy=_safe_float(acc_mean, 4),
                        acc_ci_low=clean_float(acc_lo, 4),
                        acc_ci_high=clean_float(acc_hi, 4),
                        log_loss=_safe_float(ll_mean, 4),
                        ll_ci_low=clean_float(ll_lo, 4),
                        ll_ci_high=clean_float(ll_hi, 4),
                        rps=_safe_float(rps_mean, 4),
                    )
                )
            else:
                uncertainty_oos.append(
                    UncertaintyRow(
                        mode="oos",
                        target_coverage=cov,
                        tau=clean_float(tau_display, 4),
                        actual_coverage_pct=0.0,
                        n_predicted=0,
                        n_abstained=n_holdout,
                        accuracy=0.0,
                        acc_ci_low=None,
                        acc_ci_high=None,
                        log_loss=0.0,
                        ll_ci_low=None,
                        ll_ci_high=None,
                        rps=0.0,
                    )
                )

    uncertainty_insample: list[UncertaintyRow] = []
    n_total = len(df_all)
    if n_total > 0:
        df_sorted_ent = df_all.sort_values(by="entropy", ascending=True).reset_index(drop=True)
        for cov in COVERAGES:
            n_keep = max(1, int(n_total * cov / 100))
            subset = df_sorted_ent.iloc[:n_keep]
            uncertainty_insample.append(
                UncertaintyRow(
                    mode="insample",
                    target_coverage=cov,
                    tau=clean_float(subset["entropy"].max(), 4),
                    actual_coverage_pct=_safe_float((n_keep / n_total) * 100.0, 2),
                    n_predicted=n_keep,
                    n_abstained=n_total - n_keep,
                    accuracy=_safe_float(subset["is_correct"].mean(), 4),
                    acc_ci_low=None,
                    acc_ci_high=None,
                    log_loss=_safe_float(subset["log_loss_match"].mean(), 4),
                    ll_ci_low=None,
                    ll_ci_high=None,
                    rps=_safe_float(subset["rps"].mean(), 4),
                )
            )

    return uncertainty_oos, uncertainty_insample


def _eval_draw_weight(
    probs: np.ndarray, y_idx: np.ndarray, w_draw: float
) -> tuple[int, float, float, float, float, float]:
    """Apply draw probability multiplier w_draw and return (n_draw_pred, acc, macro_f1, d_prec, d_rec, d_f1)."""
    scaled = probs.copy()
    scaled[:, 1] *= w_draw
    preds_idx = np.argmax(scaled, axis=1)
    n_draw_pred = int((preds_idx == 1).sum())
    acc = float(accuracy_score(y_idx, preds_idx))
    prec, rec, f1, _ = precision_recall_fscore_support(
        y_idx, preds_idx, labels=[0, 1, 2], zero_division=0
    )
    macro_f1 = float(np.mean(f1))
    return n_draw_pred, acc, macro_f1, float(prec[1]), float(rec[1]), float(f1[1])


def _temperature_scale_probs(probs: np.ndarray, temperature: float) -> np.ndarray:
    logits = np.log(np.clip(probs, 1e-15, 1.0))
    scaled = logits / max(temperature, 1e-6)
    exp_l = np.exp(scaled - np.max(scaled, axis=1, keepdims=True))
    return exp_l / np.sum(exp_l, axis=1, keepdims=True)


def _build_post_processing(
    df_all: pd.DataFrame,
    probs_all: np.ndarray,
    y_all_idx: np.ndarray,
    val_mask: np.ndarray,
    holdout_mask: np.ndarray,
    val_season: str,
    holdout_seasons: list[str],
) -> tuple[float, float, list[DrawTuningRow], list[PostProcessingRow]]:
    """Tune w_draw and temperature on val_season, evaluate on holdout + exploratory all-test."""
    probs_val = probs_all[val_mask]
    y_val_idx = y_all_idx[val_mask]
    probs_holdout = probs_all[holdout_mask]
    y_holdout_idx = y_all_idx[holdout_mask]

    best_w_val = 1.0
    best_mf1_val = -1.0
    draw_tuning: list[DrawTuningRow] = []

    tune_probs = probs_val if len(probs_val) > 0 else probs_all
    tune_y = y_val_idx if len(y_val_idx) > 0 else y_all_idx

    if len(tune_probs) > 0:
        for w_val in W_DRAW_GRID:
            w_f = float(w_val)
            n_d, acc, mf1, d_p, d_r, d_f1 = _eval_draw_weight(tune_probs, tune_y, w_f)
            draw_tuning.append(
                DrawTuningRow(
                    w_draw=_safe_float(w_f, 2),
                    n_draw_pred=n_d,
                    accuracy=_safe_float(acc, 4),
                    macro_f1=_safe_float(mf1, 4),
                    draw_precision=_safe_float(d_p, 4),
                    draw_recall=_safe_float(d_r, 4),
                    draw_f1=_safe_float(d_f1, 4),
                )
            )
            if mf1 > best_mf1_val:
                best_mf1_val = mf1
                best_w_val = w_f

    opt_temperature = 1.0
    if len(tune_probs) > 0:
        logits_val = np.log(np.clip(tune_probs, 1e-15, 1.0))

        def _val_ll(temp: float) -> float:
            scaled = logits_val / temp
            exp_l = np.exp(scaled - np.max(scaled, axis=1, keepdims=True))
            p_s = exp_l / np.sum(exp_l, axis=1, keepdims=True)
            return float(log_loss(tune_y, p_s, labels=[0, 1, 2]))

        res_temp = minimize_scalar(_val_ll, bounds=(0.5, 2.5), method="bounded")
        if res_temp.success and np.isfinite(res_temp.x):
            opt_temperature = float(res_temp.x)

    post_processing: list[PostProcessingRow] = []

    # (A) Strict Out-of-Sample evaluation on holdout seasons
    n_holdout = int(holdout_mask.sum())
    if n_holdout > 0:
        holdout_label = (
            f"Holdout {', '.join(holdout_seasons)} ({n_holdout} trận)"
            if len(holdout_seasons) <= 2
            else f"Holdout {holdout_seasons[0]}–{holdout_seasons[-1]} ({n_holdout} trận)"
        )
        base_ll_h = float(log_loss(y_holdout_idx, probs_holdout, labels=[0, 1, 2]))
        n_d_b, acc_b, mf1_b, d_p_b, d_r_b, _ = _eval_draw_weight(probs_holdout, y_holdout_idx, 1.0)
        post_processing.append(
            PostProcessingRow(
                protocol="Out-of-Sample",
                dataset=holdout_label,
                config="Mặc định (Argmax, T = 1.0)",
                log_loss=_safe_float(base_ll_h, 6),
                accuracy=_safe_float(acc_b, 4),
                macro_f1=_safe_float(mf1_b, 4),
                draw_recall=_safe_float(d_r_b, 4),
                draw_precision=_safe_float(d_p_b, 4),
                n_draw_pred=n_d_b,
                verdict="Cấu hình gốc trên tập Holdout, dự đoán rất ít kết quả Hòa",
            )
        )

        n_d_w, acc_w, mf1_w, d_p_w, d_r_w, _ = _eval_draw_weight(probs_holdout, y_holdout_idx, best_w_val)
        mf1_lift_pct = ((mf1_w - mf1_b) / mf1_b * 100.0) if mf1_b > 0 else 0.0
        post_processing.append(
            PostProcessingRow(
                protocol="Out-of-Sample",
                dataset=holdout_label,
                config=f"Đóng băng w_draw = {best_w_val:.2f} (từ {val_season})",
                log_loss=_safe_float(base_ll_h, 6),
                accuracy=_safe_float(acc_w, 4),
                macro_f1=_safe_float(mf1_w, 4),
                draw_recall=_safe_float(d_r_w, 4),
                draw_precision=_safe_float(d_p_w, 4),
                n_draw_pred=n_d_w,
                verdict=(
                    f"Tổng quát hóa tốt: Macro-F1 tăng từ {mf1_b:.4f} lên {mf1_w:.4f} ({mf1_lift_pct:+.1f}%)"
                    if mf1_w > mf1_b
                    else f"Macro-F1 thay đổi từ {mf1_b:.4f} thành {mf1_w:.4f} ({mf1_lift_pct:+.1f}%)"
                ),
            )
        )

        probs_holdout_calib = _temperature_scale_probs(probs_holdout, opt_temperature)
        calib_ll_h = float(log_loss(y_holdout_idx, probs_holdout_calib, labels=[0, 1, 2]))
        ll_diff = calib_ll_h - base_ll_h
        post_processing.append(
            PostProcessingRow(
                protocol="Out-of-Sample",
                dataset=holdout_label,
                config=f"Đóng băng T = {opt_temperature:.4f} (từ {val_season})",
                log_loss=_safe_float(calib_ll_h, 6),
                accuracy=_safe_float(acc_b, 4),
                macro_f1=_safe_float(mf1_b, 4),
                draw_recall=_safe_float(d_r_b, 4),
                draw_precision=_safe_float(d_p_b, 4),
                n_draw_pred=n_d_b,
                verdict=(
                    f"Log Loss giảm từ {base_ll_h:.4f} xuống {calib_ll_h:.4f} ({ll_diff:+.4f})"
                    if ll_diff < 0
                    else f"Log Loss thay đổi {ll_diff:+.4f} ({base_ll_h:.4f} -> {calib_ll_h:.4f})"
                ),
            )
        )

    # (B) Exploratory In-Sample across all test matches
    n_total = len(df_all)
    if n_total > 0:
        base_ll_all = float(log_loss(y_all_idx, probs_all, labels=[0, 1, 2]))
        all_label = f"Toàn bộ tập Test ({n_total} trận)"
        exploratory_metrics: list[tuple[float, int, float, float, float, float]] = []
        for w_val in EXPLORATORY_W_GRID:
            n_d_a, acc_a, mf1_a, d_p_a, d_r_a, _ = _eval_draw_weight(probs_all, y_all_idx, w_val)
            exploratory_metrics.append((w_val, n_d_a, acc_a, mf1_a, d_p_a, d_r_a))

        best_exp_w = max(exploratory_metrics, key=lambda x: x[3])[0]
        for w_val, n_d_a, acc_a, mf1_a, d_p_a, d_r_a in exploratory_metrics:
            verdict = (
                f"Đỉnh trần Macro-F1 In-Sample ({mf1_a:.4f})"
                if w_val == best_exp_w
                else ("Baseline chưa điều chỉnh ngưỡng" if w_val == 1.0 else f"Thăm dò trade-off (Acc = {acc_a * 100:.1f}%)")
            )
            post_processing.append(
                PostProcessingRow(
                    protocol="Exploratory In-Sample",
                    dataset=all_label,
                    config=f"w_draw = {w_val:.2f}",
                    log_loss=_safe_float(base_ll_all, 6),
                    accuracy=_safe_float(acc_a, 4),
                    macro_f1=_safe_float(mf1_a, 4),
                    draw_recall=_safe_float(d_r_a, 4),
                    draw_precision=_safe_float(d_p_a, 4),
                    n_draw_pred=n_d_a,
                    verdict=verdict,
                )
            )

    return _safe_float(best_w_val, 2, 1.0), _safe_float(opt_temperature, 4, 1.0), draw_tuning, post_processing


def _paired_bootstrap(
    loss_base: np.ndarray, loss_new: np.ndarray, rng: np.random.Generator, b_iter: int = BOOT_ITERATIONS
) -> tuple[float, float, float, float]:
    n = len(loss_base)
    if n == 0:
        return 0.0, 0.0, 0.0, 1.0
    diff = loss_new - loss_base
    delta_mean = float(diff.mean())
    if n == 1:
        return delta_mean, delta_mean, delta_mean, 1.0
    boot_idx = rng.integers(0, n, size=(b_iter, n))
    boot_diffs = diff[boot_idx].mean(axis=1)
    ci_low, ci_high = np.percentile(boot_diffs, [2.5, 97.5])
    # Two-sided equal-tail p-value, consistent with the 95% percentile CI.
    p_val = min(1.0, 2.0 * min(float(np.mean(boot_diffs >= 0.0)), float(np.mean(boot_diffs <= 0.0))))
    return delta_mean, float(ci_low), float(ci_high), p_val


def _two_sample_bootstrap(
    sample1: np.ndarray, sample2: np.ndarray, rng: np.random.Generator, b_iter: int = BOOT_ITERATIONS
) -> tuple[float, float, float, float]:
    n1, n2 = len(sample1), len(sample2)
    if n1 == 0 or n2 == 0:
        return 0.0, 0.0, 0.0, 1.0
    delta_obs = float(sample2.mean() - sample1.mean())
    if n1 == 1 and n2 == 1:
        return delta_obs, delta_obs, delta_obs, 1.0

    idx1 = rng.integers(0, n1, size=(b_iter, n1))
    idx2 = rng.integers(0, n2, size=(b_iter, n2))
    boot_diffs = sample2[idx2].mean(axis=1) - sample1[idx1].mean(axis=1)
    ci_low, ci_high = np.percentile(boot_diffs, [2.5, 97.5])

    # Vectorized permutation test for p-value
    pooled = np.concatenate([sample1, sample2])
    total_len = n1 + n2
    total_sum = float(pooled.sum())
    rand_keys = rng.random((b_iter, total_len))
    perm_idx = np.argpartition(rand_keys, kth=n2 - 1, axis=1)[:, :n2]
    sum2 = pooled[perm_idx].sum(axis=1)
    mean2 = sum2 / n2
    mean1 = (total_sum - sum2) / n1
    perm_diffs = mean2 - mean1
    p_val = float(np.mean(np.abs(perm_diffs) >= abs(delta_obs)))
    return delta_obs, float(ci_low), float(ci_high), p_val


def _derive_m0_probs(store: DataStore, val_season: str) -> dict[str, float]:
    """Derive leak-free M0 baseline H/D/A frequencies from matches strictly prior to val_season."""
    if not store.matches.empty and {"season", "result"}.issubset(store.matches.columns):
        prior = store.matches[store.matches["season"] < val_season]
        prior = prior[prior["result"].isin(CLASSES)]
        if not prior.empty:
            counts = prior["result"].value_counts()
            total = float(len(prior))
            raw = {c: max(float(counts.get(c, 0)) / total, 1e-6) for c in CLASSES}
            norm = sum(raw.values())
            return {c: raw[c] / norm for c in CLASSES}
    return {"H": 1.0 / 3.0, "D": 1.0 / 3.0, "A": 1.0 / 3.0}


def _build_significance_tests(
    df: pd.DataFrame,
    store: DataStore,
    val_season: str,
    holdout_seasons: list[str],
    rng: np.random.Generator,
) -> list[SignificanceTestRow]:
    """Run Paired Bootstrap (M3 vs M0) and Two-Sample Bootstrap Concept Drift tests."""
    rows: list[SignificanceTestRow] = []
    n_total = len(df)
    if n_total == 0:
        return rows

    # 1. Paired Bootstrap: M3 vs M0 historical baseline
    p_m0 = _derive_m0_probs(store, val_season)
    loss_m0 = np.array([-np.log(p_m0[str(r)]) for r in df["true_result"]], dtype=float)
    loss_m3 = df["log_loss_match"].to_numpy(dtype=float)
    d_m0, ci_l_m0, ci_h_m0, p_val_m0 = _paired_bootstrap(loss_m0, loss_m3, rng)
    sig_m0 = bool(p_val_m0 < 0.05 and (ci_h_m0 < 0.0 or ci_l_m0 > 0.0))
    rows.append(
        SignificanceTestRow(
            test_name=f"Paired Bootstrap (N = {n_total})",
            comparison="M3 (LR 6 + lam_diff) vs M0 (Tần suất lịch sử)",
            metric="Log Loss",
            base_score=_safe_float(loss_m0.mean(), 6),
            new_score=_safe_float(loss_m3.mean(), 6),
            delta=_safe_float(d_m0, 6),
            ci_low=_safe_float(ci_l_m0, 6),
            ci_high=_safe_float(ci_h_m0, 6),
            p_value=_safe_float(p_val_m0, 6),
            significant=sig_m0,
            conclusion=(
                f"M3 vượt trội M0 có ý nghĩa thống kê (Delta = {d_m0:+.4f}, p < 0.001)"
                if sig_m0 and d_m0 < 0 and p_val_m0 < 0.001
                else (
                    f"Chênh lệch có ý nghĩa thống kê (Delta = {d_m0:+.4f}, p = {p_val_m0:.4f})"
                    if sig_m0
                    else f"Chưa đủ bằng chứng thống kê khác biệt so với M0 (p = {p_val_m0:.4f})"
                )
            ),
        )
    )

    # 2. Concept Drift: val_season vs each subsequent holdout season
    l_val = df.loc[df["season"] == val_season, "log_loss_match"].to_numpy(dtype=float)
    for h_season in holdout_seasons:
        l_hold = df.loc[df["season"] == h_season, "log_loss_match"].to_numpy(dtype=float)
        if len(l_val) == 0 or len(l_hold) == 0:
            continue
        d_cd, ci_l_cd, ci_h_cd, p_val_cd = _two_sample_bootstrap(l_val, l_hold, rng)
        sig_cd = bool(p_val_cd < 0.05 and (ci_l_cd > 0.0 or ci_h_cd < 0.0))
        if sig_cd:
            concl = (
                f"Có ý nghĩa thống kê (p = {p_val_cd:.4f}): Log Loss dịch chuyển {d_cd:+.4f} so với {val_season}"
            )
        else:
            concl = (
                f"Chưa đủ ý nghĩa thống kê (CI chứa 0, delta = {d_cd:+.4f}, N2 = {len(l_hold)})"
            )
        rows.append(
            SignificanceTestRow(
                test_name=f"Two-Sample Bootstrap (N1={len(l_val)}, N2={len(l_hold)})",
                comparison=f"Mùa {h_season} vs Mùa {val_season} (Concept Drift)",
                metric="Log Loss",
                base_score=_safe_float(l_val.mean(), 6),
                new_score=_safe_float(l_hold.mean(), 6),
                delta=_safe_float(d_cd, 6),
                ci_low=_safe_float(ci_l_cd, 6),
                ci_high=_safe_float(ci_h_cd, 6),
                p_value=_safe_float(p_val_cd, 4),
                significant=sig_cd,
                conclusion=concl,
            )
        )

    return rows


def _build_temporal_drift(
    df: pd.DataFrame,
) -> tuple[list[TemporalDriftPoint], list[SeasonBoundary]]:
    """Compute rolling 50-match (min_periods=10) Log Loss & Accuracy plus season boundaries."""
    if df.empty:
        return [], []

    roll_ll = df["log_loss_match"].astype(float).rolling(window=50, min_periods=10).mean()
    roll_acc = df["is_correct"].astype(float).rolling(window=50, min_periods=10).mean()

    temporal_drift: list[TemporalDriftPoint] = []
    for idx in range(len(df)):
        ll_v = roll_ll.iat[idx]
        acc_v = roll_acc.iat[idx]
        if pd.notna(ll_v) and pd.notna(acc_v):
            temporal_drift.append(
                TemporalDriftPoint(
                    match_index=idx + 1,
                    date=str(df["date"].iat[idx]),
                    season=str(df["season"].iat[idx]),
                    rolling_ll=_safe_float(ll_v, 4),
                    rolling_acc=_safe_float(acc_v, 4),
                )
            )

    season_boundaries: list[SeasonBoundary] = []
    seen_seasons: list[str] = []
    for s in df["season"].astype(str):
        if s not in seen_seasons:
            seen_seasons.append(s)

    for s in seen_seasons:
        idx_arr = np.flatnonzero(df["season"].astype(str).to_numpy() == s)
        if len(idx_arr) > 0:
            season_boundaries.append(
                SeasonBoundary(
                    season=s,
                    start_index=int(idx_arr[0]) + 1,
                    end_index=int(idx_arr[-1]) + 1,
                    n_matches=int(len(idx_arr)),
                )
            )

    return temporal_drift, season_boundaries


def _compute_deep_evaluation(store: DataStore) -> DeepEvaluationResponse:
    df, probs, y_true_idx = _prepare_eval_df(store)
    if df.empty:
        return DeepEvaluationResponse(
            val_season="",
            holdout_seasons=[],
            n_val=0,
            n_holdout=0,
            n_total=0,
            best_w_draw=1.0,
            opt_temperature=1.0,
            sliced_by_phase=[],
            sliced_by_tier=[],
            uncertainty_oos=[],
            uncertainty_insample=[],
            draw_tuning=[],
            post_processing=[],
            significance_tests=[],
            temporal_drift=[],
            season_boundaries=[],
        )

    test_seasons = sorted(df["season"].dropna().astype(str).unique().tolist())
    val_season = test_seasons[0]
    holdout_seasons = test_seasons[1:]

    val_mask = (df["season"].astype(str) == val_season).to_numpy()
    holdout_mask = df["season"].astype(str).isin(holdout_seasons).to_numpy()

    df_val = df[val_mask]
    df_holdout = df[holdout_mask]

    rng = np.random.default_rng(BOOT_SEED)

    sliced_by_phase, sliced_by_tier = _build_sliced_evaluation(df, store, test_seasons)
    uncertainty_oos, uncertainty_insample = _build_uncertainty_rows(df_val, df_holdout, df, rng)
    best_w_draw, opt_temperature, draw_tuning, post_processing = _build_post_processing(
        df, probs, y_true_idx, val_mask, holdout_mask, val_season, holdout_seasons
    )
    significance_tests = _build_significance_tests(df, store, val_season, holdout_seasons, rng)
    temporal_drift, season_boundaries = _build_temporal_drift(df)

    return DeepEvaluationResponse(
        val_season=val_season,
        holdout_seasons=holdout_seasons,
        n_val=int(len(df_val)),
        n_holdout=int(len(df_holdout)),
        n_total=int(len(df)),
        best_w_draw=best_w_draw,
        opt_temperature=opt_temperature,
        sliced_by_phase=sliced_by_phase,
        sliced_by_tier=sliced_by_tier,
        uncertainty_oos=uncertainty_oos,
        uncertainty_insample=uncertainty_insample,
        draw_tuning=draw_tuning,
        post_processing=post_processing,
        significance_tests=significance_tests,
        temporal_drift=temporal_drift,
        season_boundaries=season_boundaries,
    )


def get_deep_evaluation(store: DataStore) -> DeepEvaluationResponse:
    """Return cached DeepEvaluationResponse keyed by store.version with thread-safe Bootstrap B=2000."""
    global _CACHED_VERSION, _CACHED_RESPONSE

    version = store.version
    # Readers and writers synchronize the complete version/response pair.
    with _CACHE_LOCK:
        if _CACHED_VERSION == version and _CACHED_RESPONSE is not None:
            return _CACHED_RESPONSE
        result = _compute_deep_evaluation(store)
        _CACHED_VERSION = version
        _CACHED_RESPONSE = result
        return result
