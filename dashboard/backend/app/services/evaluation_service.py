"""Model Evaluation, Confusion Matrix, Calibration (ECE), Pure-Football Hypotheses (H1-H8, H10) & Test Explorer."""
from __future__ import annotations

import numpy as np
import pandas as pd

from modeling.poisson_dc import score_matrix

from ..core.store import DataStore, clean_float, clean_int, get_club_meta
from ..schemas.models import (
    ClassMetricRow,
    EvaluationSummaryResponse,
    ExactScoreMethodRow,
    GoalAverageComparison,
    GoalComponentMetricRow,
    HypothesisRow,
    PredictionRow,
    PredictionsPageResponse,
    ReliabilityBin,
    ReliabilitySeries,
    RollingAccuracyPoint,
    ScoreDistributionCompareItem,
    ScoreEvaluationSummary,
    SeasonBreakdownRow,
    TestMetricRow,
)
from .network_service import (
    read_link_eval_baselines,
    read_link_eval_n_matches,
    read_link_eval_no_odds,
)

CLASSES = ["H", "D", "A"]
CLASS_NAMES = {"H": "Chủ nhà thắng (H)", "D": "Hòa (D)", "A": "Đội khách thắng (A)"}
PROB_COL = {"H": "p_home", "D": "p_draw", "A": "p_away"}


def _valid_numeric_rows(df: pd.DataFrame, numeric: list[str], other: list[str]) -> pd.DataFrame:
    if not set(numeric + other).issubset(df.columns):
        return pd.DataFrame(columns=numeric + other)
    work = df.copy()
    for col in numeric:
        work[col] = pd.to_numeric(work[col], errors="coerce")
    return work[np.isfinite(work[numeric]).all(axis=1)].dropna(subset=other)


def _prepare_test_df(store: DataStore) -> pd.DataFrame:
    required = {
        "match_id", "season", "date", "home_team", "away_team", "p_home", "p_draw", "p_away",
        "pred_result", "true_result", "true_score", "pred_home_goals", "pred_away_goals",
        "likeliest_score", "exp_home_goals", "exp_away_goals",
    }
    if store.predictions_test.empty or not required.issubset(store.predictions_test.columns):
        return pd.DataFrame(
            columns=[
                "match_id", "season", "date", "home_team", "away_team",
                "p_home", "p_draw", "p_away", "pred_result", "true_result",
                "pred_home_goals", "pred_away_goals", "likeliest_score",
                "exp_home_goals", "exp_away_goals", "true_score",
                "true_hg", "true_ag", "log_loss", "correct", "upset",
            ]
        )
    df = store.predictions_test.copy()
    valid_mask = df["true_result"].isin(CLASSES) & df["pred_result"].isin(CLASSES)
    for col in ("p_home", "p_draw", "p_away"):
        df[col] = pd.to_numeric(df[col], errors="coerce")
        valid_mask &= np.isfinite(df[col]) & df[col].between(0.0, 1.0)
    valid_mask &= df[["p_home", "p_draw", "p_away"]].sum(axis=1).gt(0.0)
    for col in ("pred_home_goals", "pred_away_goals", "exp_home_goals", "exp_away_goals"):
        df[col] = pd.to_numeric(df[col], errors="coerce")
        valid_mask &= np.isfinite(df[col]) & df[col].ge(0.0)
    df = df[valid_mask].copy()

    # Parse true_score "hg-ag" strictly without fabricating 0-0 for malformed entries
    extracted = df["true_score"].astype(str).str.extract(r"^\s*(\d+)\s*-\s*(\d+)\s*$")
    df["true_hg"] = pd.to_numeric(extracted[0], errors="coerce")
    df["true_ag"] = pd.to_numeric(extracted[1], errors="coerce")

    p_true = np.select(
        [df["true_result"] == "H", df["true_result"] == "D", df["true_result"] == "A"],
        [df["p_home"], df["p_draw"], df["p_away"]],
        default=np.nan,
    )
    df["log_loss"] = -np.log(np.clip(p_true.astype(float), 1e-12, 1.0))
    df["correct"] = df["pred_result"] == df["true_result"]
    p_pred = np.select(
        [df["pred_result"] == "H", df["pred_result"] == "D", df["pred_result"] == "A"],
        [df["p_home"], df["p_draw"], df["p_away"]],
        default=df[["p_home", "p_draw", "p_away"]].max(axis=1),
    )
    df["upset"] = (~df["correct"]) & (p_pred >= 0.50)
    return df


def _build_score_evaluation(df: pd.DataFrame, rho: float = 0.0) -> ScoreEvaluationSummary | None:
    """Compute dynamic scoreline & goal-distribution evaluation metrics from predictions_test (11x11 Dixon-Coles)."""
    if df.empty:
        return None

    work = df.copy()
    for col in ("true_hg", "true_ag", "exp_home_goals", "exp_away_goals"):
        work[col] = pd.to_numeric(work[col], errors="coerce")

    valid = work[
        work["true_hg"].notna()
        & work["true_ag"].notna()
        & work["exp_home_goals"].notna()
        & work["exp_away_goals"].notna()
    ].copy()
    n_valid = len(valid)
    if n_valid == 0:
        return None

    th = valid["true_hg"].astype(float).to_numpy()
    ta = valid["true_ag"].astype(float).to_numpy()
    eh = valid["exp_home_goals"].astype(float).to_numpy()
    ea = valid["exp_away_goals"].astype(float).to_numpy()
    tdiff = th - ta
    ediff = eh - ea
    ttot = th + ta
    etot = eh + ea

    ddof = 1 if n_valid > 1 else 0
    component_specs = (
        ("home_goals", "Bàn thắng Đội nhà", th, eh),
        ("away_goals", "Bàn thắng Đội khách", ta, ea),
        ("goal_diff", "Hiệu số bàn thắng", tdiff, ediff),
        ("total_goals", "Tổng số bàn thắng", ttot, etot),
    )
    goal_components: list[GoalComponentMetricRow] = []
    var_by_key: dict[str, float] = {}
    for key, label, y_true, y_pred in component_specs:
        err = y_true - y_pred
        std_val = float(np.std(y_true, ddof=ddof))
        var_val = float(np.var(y_true, ddof=ddof))
        var_by_key[key] = var_val
        goal_components.append(
            GoalComponentMetricRow(
                key=key,
                label=label,
                actual_mean=round(float(np.mean(y_true)), 4),
                pred_mean=round(float(np.mean(y_pred)), 4),
                actual_std=round(std_val, 4),
                actual_var=round(var_val, 4),
                mae=round(float(np.mean(np.abs(err))), 4),
                rmse=round(float(np.sqrt(np.mean(err ** 2))), 4),
            )
        )

    h_var = var_by_key["home_goals"]
    a_var = var_by_key["away_goals"]
    away_vs_home_var_diff_pct = (
        round(((a_var - h_var) / h_var) * 100.0, 2) if h_var > 0 else 0.0
    )

    true_score_str = (
        valid["true_hg"].astype(int).astype(str)
        + "-"
        + valid["true_ag"].astype(int).astype(str)
    )
    likeliest_str = valid["likeliest_score"].astype(str).str.strip()

    mode_counts = true_score_str.value_counts()
    mode_score = str(mode_counts.index[0])
    mode_actual_count = int(mode_counts.iloc[0])
    mode_pred_count = int((likeliest_str == mode_score).sum())

    likeliest_hits = int((likeliest_str == true_score_str).sum())

    phg = pd.to_numeric(valid["pred_home_goals"], errors="coerce")
    pag = pd.to_numeric(valid["pred_away_goals"], errors="coerce")
    valid_pair_mask = phg.notna() & pag.notna()
    n_pair = int(valid_pair_mask.sum())
    if n_pair > 0:
        consistent_pair_str = (
            phg[valid_pair_mask].astype(int).astype(str)
            + "-"
            + pag[valid_pair_mask].astype(int).astype(str)
        )
        consistent_hits = int(
            (consistent_pair_str == true_score_str.loc[valid_pair_mask]).sum()
        )
    else:
        n_pair = n_valid
        consistent_hits = 0

    exact_score_methods = [
        ExactScoreMethodRow(
            key="naive_mode",
            label=f"Mốc cơ sở (luôn đoán {mode_score})",
            mechanism=f"Luôn chọn tỷ số phổ biến nhất ({mode_score})",
            hits=mode_actual_count,
            n=n_valid,
            accuracy=round(mode_actual_count / n_valid, 4),
        ),
        ExactScoreMethodRow(
            key="likeliest_score",
            label="Tỷ số khả dĩ nhất (Dixon–Coles mode)",
            mechanism="Chọn ô có xác suất cao nhất argmax P(i, j) trên ma trận 11×11 (Dixon–Coles)",
            hits=likeliest_hits,
            n=n_valid,
            accuracy=round(likeliest_hits / n_valid, 4),
        ),
        ExactScoreMethodRow(
            key="consistent_pair",
            label="Tỷ số khớp kết quả H/D/A",
            mechanism="Chọn tỷ số cao nhất khớp nhãn kết quả chính (pred_home/away_goals)",
            hits=consistent_hits,
            n=n_pair,
            accuracy=round(consistent_hits / max(n_pair, 1), 4),
        ),
    ]

    M = score_matrix(np.clip(eh, 1e-6, None), np.clip(ea, 1e-6, None), rho)
    max_g_i = M.shape[1] - 1
    max_g_j = M.shape[2] - 1
    th_c = np.clip(th.astype(int), 0, max_g_i)
    ta_c = np.clip(ta.astype(int), 0, max_g_j)
    p_scores = M[np.arange(n_valid), th_c, ta_c]
    poisson_log_likelihood = round(float(np.mean(np.log(np.clip(p_scores, 1e-15, 1.0)))), 4)

    ii, jj = np.meshgrid(np.arange(M.shape[1]), np.arange(M.shape[2]), indexing="ij")
    p_over_2_5 = M[:, (ii + jj) >= 3].sum(axis=1)
    true_over_2_5 = (ttot > 2.5).astype(float)
    brier_over_2_5 = round(float(np.mean((p_over_2_5 - true_over_2_5) ** 2)), 4)
    actual_over_2_5_rate = round(float(true_over_2_5.mean()), 4)

    pred_counts = likeliest_str.value_counts()
    top_true = mode_counts.head(10)
    top_score_distribution = [
        ScoreDistributionCompareItem(
            score=str(score_lbl),
            actual_count=int(actual_cnt),
            actual_pct=round((int(actual_cnt) / n_valid) * 100.0, 2),
            pred_count=int(pred_counts.get(score_lbl, 0)),
            pred_pct=round((int(pred_counts.get(score_lbl, 0)) / n_valid) * 100.0, 2),
        )
        for score_lbl, actual_cnt in top_true.items()
    ]

    return ScoreEvaluationSummary(
        n_valid=n_valid,
        mode_score=mode_score,
        mode_actual_count=mode_actual_count,
        mode_actual_pct=round((mode_actual_count / n_valid) * 100.0, 2),
        mode_pred_count=mode_pred_count,
        mode_pred_pct=round((mode_pred_count / n_valid) * 100.0, 2),
        away_vs_home_var_diff_pct=away_vs_home_var_diff_pct,
        poisson_log_likelihood=poisson_log_likelihood,
        brier_over_2_5=brier_over_2_5,
        actual_over_2_5_rate=actual_over_2_5_rate,
        goal_components=goal_components,
        exact_score_methods=exact_score_methods,
        top_score_distribution=top_score_distribution,
    )


def get_evaluation_summary(store: DataStore) -> EvaluationSummaryResponse:
    df = _prepare_test_df(store)
    n_test = len(df)

    # Test metrics table (including Bookmaker market reference; H9 remains excluded below)
    test_metrics = [
        TestMetricRow(
            model=str(r.model),
            n=int(r.n),
            log_loss=round(float(r.log_loss), 4),
            rps=round(float(r.rps), 4),
            brier=round(float(r.brier), 4),
            accuracy=round(float(r.accuracy), 4),
        )
        for r in _valid_numeric_rows(store.test_metrics, ["n", "log_loss", "rps", "brier", "accuracy"], ["model"]).itertuples()
    ]

    # Pure-football hypotheses H1-H8 + H10 from Link Analysis (exclude H9/bookmaker)
    hypotheses: list[HypothesisRow] = []
    for r in _valid_numeric_rows(
        store.hypothesis_tests, ["n_matches", "delta", "CI_low", "CI_high"],
        ["H", "hypothesis", "eval_seasons", "LL_base", "LL_new", "verdict"],
    ).itertuples():
        h_code = str(r.H)
        h_text = str(r.hypothesis).lower()
        verdict_text = str(r.verdict).lower()
        if h_code == "H9" or "bookmaker" in h_text or "odds" in h_text or "bookmaker" in verdict_text:
            continue
        hypotheses.append(
            HypothesisRow(
                H=h_code,
                hypothesis=str(r.hypothesis),
                n_matches=int(r.n_matches),
                eval_seasons=str(r.eval_seasons),
                ll_base=clean_float(r.LL_base, 4),
                ll_new=clean_float(r.LL_new, 4),
                delta=round(float(r.delta), 4),
                ci_low=round(float(r.CI_low), 4),
                ci_high=round(float(r.CI_high), 4),
                verdict=str(r.verdict),
                source="Modeling TV7",
            )
        )

    link_eval = _valid_numeric_rows(store.link_eval_summary, ["log_loss", "delta", "lo", "hi"], ["config", "model"])
    h10_rows = (
        link_eval[link_eval["config"].astype(str).str.contains("85", regex=False, na=False)]
        if not link_eval.empty else pd.DataFrame()
    )
    if not h10_rows.empty:
        # Main H10 result in link_analysis/README.md and the final report is Gradient Boosting (hgb), pure-football (no odds)
        hgb_h10 = h10_rows[h10_rows["model"].astype(str).str.lower() == "hgb"]
        r10 = hgb_h10.iloc[0] if not hgb_h10.empty else h10_rows.iloc[0]
        model_key = str(r10["model"])
        no_odds_h10 = read_link_eval_no_odds().get(model_key)
        if no_odds_h10 is not None:
            ll_base = round(no_odds_h10["ll_base"], 4)
            ll_new = round(no_odds_h10["ll_new"], 4)
            delta_val = round(no_odds_h10["delta"], 4)
            ci_lo = round(no_odds_h10["lo"], 4)
            ci_hi = round(no_odds_h10["hi"], 4)
            h10_desc = "Graph features (gr_*) add to 82 pure-football tabular features (Elo included)"
        else:
            delta_val = round(float(r10["delta"]), 4)
            ci_lo = round(float(r10["lo"]), 4)
            ci_hi = round(float(r10["hi"]), 4)
            ll_base = read_link_eval_baselines().get(model_key) or round(
                float(r10["log_loss"]) - float(r10["delta"]), 4
            )
            ll_new = round(float(r10["log_loss"]), 4)
            h10_desc = "Graph features (gr_*) add to the tabular features (Elo included)"
        h10_verdict = (
            "USEFUL"
            if ci_hi < 0
            else ("worse" if ci_lo > 0 else "not enough evidence")
        )
        m_2010 = store.matches[store.matches["season"] >= "2010/11"]
        # Use the number of matches actually evaluated, not the current row count
        n_h10_matches = read_link_eval_n_matches() or int(len(m_2010))
        h10_seasons = (
            f"{m_2010['season'].min()}->{m_2010['season'].max()}"
            if not m_2010.empty
            else ""
        )
        hypotheses.append(
            HypothesisRow(
                H="H10",
                hypothesis=h10_desc,
                n_matches=n_h10_matches,
                eval_seasons=h10_seasons,
                ll_base=ll_base,
                ll_new=ll_new,
                delta=delta_val,
                ci_low=ci_lo,
                ci_high=ci_hi,
                verdict=h10_verdict,
                source="Link Analysis TV5",
            )
        )

    # Confusion Matrix & Per-class Precision / Recall / F1
    cm: list[list[int]] = []
    class_metrics: list[ClassMetricRow] = []
    for t_lbl in CLASSES:
        row_counts = [
            int(((df["true_result"] == t_lbl) & (df["pred_result"] == p_lbl)).sum())
            for p_lbl in CLASSES
        ]
        cm.append(row_counts)

    for lbl in CLASSES:
        tp = int(((df["true_result"] == lbl) & (df["pred_result"] == lbl)).sum())
        fp = int(((df["true_result"] != lbl) & (df["pred_result"] == lbl)).sum())
        fn = int(((df["true_result"] == lbl) & (df["pred_result"] != lbl)).sum())
        support = int((df["true_result"] == lbl).sum())
        prec = tp / max(tp + fp, 1)
        rec = tp / max(tp + fn, 1)
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        class_metrics.append(
            ClassMetricRow(
                label=lbl,
                name=CLASS_NAMES[lbl],
                precision=round(prec, 4),
                recall=round(rec, 4),
                f1=round(f1, 4),
                support=support,
            )
        )

    macro_f1 = float(np.mean([c.f1 for c in class_metrics]))
    accuracy = float(df["correct"].mean()) if n_test > 0 else 0.0

    # Goal MAE & RMSE (filter valid parsed true_hg/true_ag)
    valid_goals = df[df["true_hg"].notna() & df["true_ag"].notna()]
    if not valid_goals.empty:
        err_h = valid_goals["exp_home_goals"].astype(float) - valid_goals["true_hg"].astype(float)
        err_a = valid_goals["exp_away_goals"].astype(float) - valid_goals["true_ag"].astype(float)
        home_mae = float(np.abs(err_h).mean())
        away_mae = float(np.abs(err_a).mean())
        home_rmse = float(np.sqrt((err_h ** 2).mean()))
        away_rmse = float(np.sqrt((err_a ** 2).mean()))
    else:
        home_mae = away_mae = home_rmse = away_rmse = 0.0

    exact_score_rate = (
        float((df["likeliest_score"].astype(str) == df["true_score"].astype(str)).mean())
        if n_test > 0
        else 0.0
    )
    phg_s = pd.to_numeric(df["pred_home_goals"], errors="coerce")
    pag_s = pd.to_numeric(df["pred_away_goals"], errors="coerce")
    valid_pred_score = phg_s.notna() & pag_s.notna()
    if valid_pred_score.any():
        consistent_score_series = (
            phg_s[valid_pred_score].astype(int).astype(str)
            + "-"
            + pag_s[valid_pred_score].astype(int).astype(str)
        )
        consistent_exact_score_rate = float(
            (consistent_score_series == df.loc[valid_pred_score, "true_score"].astype(str)).mean()
        )
    else:
        consistent_exact_score_rate = 0.0

    # 10-bin Reliability Diagram & ECE for H, D, A
    edges = np.linspace(0.0, 1.0, 11)
    reliability: list[ReliabilitySeries] = []
    for lbl in CLASSES:
        probs = df[PROB_COL[lbl]].astype(float).values
        obs = (df["true_result"] == lbl).astype(float).values
        bins_out: list[ReliabilityBin] = []
        ece = 0.0
        for b in range(10):
            lo, hi = edges[b], edges[b + 1]
            mask = (probs >= lo) & (probs <= hi if b == 9 else probs < hi)
            cnt = int(mask.sum())
            if cnt > 0 and n_test > 0:
                mp = float(probs[mask].mean())
                of = float(obs[mask].mean())
                ece += (cnt / n_test) * abs(of - mp)
                bins_out.append(
                    ReliabilityBin(
                        bin_center=round((lo + hi) / 2, 2),
                        mean_pred=round(mp, 4),
                        observed_freq=round(of, 4),
                        count=cnt,
                    )
                )
        reliability.append(ReliabilitySeries(label=lbl, ece=round(ece, 4), bins=bins_out))

    # Season breakdown
    season_breakdown: list[SeasonBreakdownRow] = []
    for s_name in sorted(df["season"].dropna().unique()):
        sub = df[df["season"] == s_name]
        sub_goals = sub[sub["true_hg"].notna() & sub["true_ag"].notna()]
        h_mae_s = (
            float(np.abs(sub_goals["exp_home_goals"] - sub_goals["true_hg"]).mean())
            if not sub_goals.empty
            else 0.0
        )
        a_mae_s = (
            float(np.abs(sub_goals["exp_away_goals"] - sub_goals["true_ag"]).mean())
            if not sub_goals.empty
            else 0.0
        )
        season_breakdown.append(
            SeasonBreakdownRow(
                season=str(s_name),
                n=len(sub),
                log_loss=round(float(sub["log_loss"].mean()), 4),
                accuracy=round(float(sub["correct"].mean()), 4),
                home_goal_mae=round(h_mae_s, 3),
                away_goal_mae=round(a_mae_s, 3),
            )
        )

    # Rolling 38-match accuracy & predicted vs actual goal averages
    df_sorted = df.sort_values(["date", "match_id"]).reset_index(drop=True)
    roll_series = df_sorted["correct"].astype(float).rolling(38, min_periods=10).mean()
    rolling_accuracy = [
        RollingAccuracyPoint(
            date=str(df_sorted.loc[idx, "date"]),
            season=str(df_sorted.loc[idx, "season"]),
            match_index=int(idx) + 1,
            rolling_acc=round(float(val), 4),
        )
        for idx, val in roll_series.items()
        if pd.notna(val)
    ]

    goal_averages = (
        GoalAverageComparison(
            actual_home_avg=round(float(valid_goals["true_hg"].mean()), 3),
            pred_home_avg=round(float(valid_goals["exp_home_goals"].mean()), 3),
            actual_away_avg=round(float(valid_goals["true_ag"].mean()), 3),
            pred_away_avg=round(float(valid_goals["exp_away_goals"].mean()), 3),
        )
        if not valid_goals.empty
        else None
    )

    return EvaluationSummaryResponse(
        n_test=n_test,
        final_model=str(store.run_info.get("final_model", "M3 LR 6 + lam_diff")),
        macro_f1=round(macro_f1, 4),
        accuracy=round(accuracy, 4),
        home_goal_mae=round(home_mae, 3),
        away_goal_mae=round(away_mae, 3),
        home_goal_rmse=round(home_rmse, 3),
        away_goal_rmse=round(away_rmse, 3),
        exact_score_rate=round(exact_score_rate, 4),
        consistent_exact_score_rate=round(consistent_exact_score_rate, 4),
        test_metrics=test_metrics,
        hypotheses=hypotheses,
        class_metrics=class_metrics,
        confusion_matrix=cm,
        confusion_labels=CLASSES,
        reliability=reliability,
        season_breakdown=season_breakdown,
        rolling_accuracy=rolling_accuracy,
        goal_averages=goal_averages,
        score_evaluation=_build_score_evaluation(
            df,
            rho=float(store.run_info.get("rho_dixon_coles_eval", store.model_bundle.get("rho", 0.0))),
        ),
    )


def get_predictions(
    store: DataStore,
    season: str = "all",
    team: str = "",
    outcome: str = "all",
    sort: str = "log_loss_desc",
    limit: int = 30,
    offset: int = 0,
) -> PredictionsPageResponse:
    df = _prepare_test_df(store)

    if season and season != "all":
        df = df[df["season"] == season]
    if team.strip():
        q = team.strip().lower()
        df = df[
            df["home_team"].astype(str).str.lower().str.contains(q, regex=False, na=False)
            | df["away_team"].astype(str).str.lower().str.contains(q, regex=False, na=False)
        ]
    if outcome == "correct":
        df = df[df["correct"]]
    elif outcome == "wrong":
        df = df[~df["correct"]]
    elif outcome == "upset":
        df = df[df["upset"]]

    if sort == "log_loss_desc":
        df = df.sort_values("log_loss", ascending=False)
    elif sort == "confidence_desc":
        df = df.assign(_maxp=df[["p_home", "p_draw", "p_away"]].max(axis=1)).sort_values("_maxp", ascending=False)
    else:
        df = df.sort_values(["date", "match_id"], ascending=False)

    total = len(df)
    page_df = df.iloc[offset : offset + limit]

    items = []
    for r in page_df.itertuples():
        hm = get_club_meta(str(r.home_team))
        am = get_club_meta(str(r.away_team))
        items.append(
            PredictionRow(
                match_id=str(r.match_id),
                season=str(r.season),
                date=str(r.date),
                home_team=str(r.home_team),
                away_team=str(r.away_team),
                home_id=str(hm["club_id"]),
                away_id=str(am["club_id"]),
                p_home=round(float(r.p_home), 4),
                p_draw=round(float(r.p_draw), 4),
                p_away=round(float(r.p_away), 4),
                pred_result=str(r.pred_result),
                true_result=str(r.true_result),
                exp_home_goals=round(float(r.exp_home_goals), 2),
                exp_away_goals=round(float(r.exp_away_goals), 2),
                likeliest_score=str(r.likeliest_score),
                pred_score_consistent=f"{clean_int(r.pred_home_goals) or 0}-{clean_int(r.pred_away_goals) or 0}",
                true_score=str(r.true_score),
                log_loss=round(float(r.log_loss), 4),
                correct=bool(r.correct),
                upset=bool(r.upset),
            )
        )

    return PredictionsPageResponse(total=total, items=items)
