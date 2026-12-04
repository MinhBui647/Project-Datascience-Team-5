"""Train the whole "Đánh giá đội bóng" system (TV7) behind the EDA readiness gate.

    1. strength  Ridge: rest-of-season points per match             -> m1_strength.py
    2. style     Elo regression + PCA + kNN: style beyond strength   -> m2_style.py
    3. schedule  linear: points in 5 matches ~ own Elo + difficulty  -> m3_schedule.py
    4a match     Poisson + Dixon-Coles + logistic, selective layer   -> m4a_match.py
    4b lineup    logistic: will a player start (+ injuries)          -> m4b_lineup.py
    4c tactics   player OVR, replacements, formation vs opponent     -> m4c_tactics.py
    5. track     no training; served by predict.py                   -> m5_track.py
    6. season    Monte Carlo of the rest of the season on the 4a goals model (sigma by backtest) -> m6_season.py
A module the gate marks NOT_READY is skipped and the reason (who has to fix what) is printed.
Same split for every module: config/splits.json (train / dev / test_from); test is evaluated once, then every
module is refit on all completed data for serving.

Writes Training_ML_Hethong/:
    models/models.joblib, model_features.json, MODEL_CARD.md, test_metrics.csv, predictions_test.csv (4a),
    models/predictions_test_<module>.csv, models/weights/<module>_weights.csv, models/training_data/<module>.csv(.gz),
    models/selection/*.csv (how inputs / thresholds were chosen on dev)
    test_metrics.csv, predictions_test.csv, run_info.json, accuracy_by_train_start.csv / _per_season.csv / .png
Usage: python Training_ML_Hethong/train.py         exit 2 = readiness gate closed
"""
from __future__ import annotations

import json
import shutil
import sys
import time
import warnings
from datetime import datetime, timedelta, timezone

import joblib
import pandas as pd

import common
import m1_strength
import m2_style
import m3_schedule
import m4a_match
import m4b_lineup
import m4c_tactics
import m6_season
import readiness_gate as rg

warnings.filterwarnings("ignore")
TRAINERS = {"strength": m1_strength, "style": m2_style, "schedule": m3_schedule, "match": m4a_match,
            "season": m6_season, "lineup": m4b_lineup, "tactics": m4c_tactics}
GATE_OF = {"tactics": "lineup",     # 4c uses the player data the gate checks for 4b
           "season": "match"}       # 6 is built on the 4a goals model
MODULE_NAMES = {"tactics": "4c. Chiến thuật", "season": "6. Mô phỏng mùa giải"}


def _num(v):
    return f"{v:.4f}" if isinstance(v, float) else str(v)


def headline(metrics: pd.DataFrame, module: str, names) -> dict:
    """Main model's test value of each headline metric (rows of the 'main' model first, never a baseline)."""
    m = metrics[metrics.module.eq(module)]
    m = pd.concat([m[m.model.str.startswith("main")], m[~m.model.str.contains("baseline|M0|tham chiếu")]])
    return {n: float(m[m.metric.eq(n)].value.iloc[0]) for n in names if m.metric.eq(n).any()}


def write_outputs(results: dict, skipped: dict, gate, data, started: float) -> None:
    M, H = rg.MODELS, rg.HERE
    for sub in ["weights", "training_data", "selection"]:
        (M / sub).mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")
    joblib.dump({k: r.model for k, r in results.items()} | {"trained_at": now}, M / "models.joblib")

    metrics = pd.DataFrame([row for r in results.values() for row in r.metrics])
    metrics.to_csv(M / "test_metrics.csv", index=False)
    shutil.copy2(M / "test_metrics.csv", H / "test_metrics.csv")
    for k, r in results.items():
        r.weights.to_csv(M / "weights" / f"{k}_weights.csv", index=False)
        big = len(r.training_data) > 50_000
        r.training_data.to_csv(M / "training_data" / f"{k}.csv{'.gz' if big else ''}", index=False)
        if r.test_predictions is not None:
            name = "predictions_test.csv" if k == "match" else                 f"predictions_test_{k}.csv{'.gz' if len(r.test_predictions) > 50_000 else ''}"
            r.test_predictions.to_csv(M / name, index=False)
    if "match" in results:
        shutil.copy2(M / "predictions_test.csv", H / "predictions_test.csv")
        results["match"].extra["selective_table"].to_csv(M / "selection" / "match_selective_thresholds.csv", index=False)
        results["match"].extra["reliability"].to_csv(M / "selection" / "match_reliability.csv", index=False)
        results["match"].extra["own_table"].to_csv(M / "selection" / "match_own_model_blend.csv", index=False)
        results["match"].extra["draw_table"].to_csv(M / "selection" / "match_draw_label.csv", index=False)
        greedy = results["match"].hyperparameters["greedy"]
        pd.DataFrame([{**g, "target": t} for t, rows in greedy.items() for g in rows]) \
            .to_csv(M / "selection" / "match_greedy_conditional.csv", index=False)
    if "strength" in results:
        results["strength"].training_data.attrs["selection"].to_csv(M / "selection" / "strength_input_sets.csv",
                                                                    index=False)
    if "lineup" in results:
        results["lineup"].extra["sure_table_dev"].to_csv(M / "selection" / "lineup_sure_threshold_dev.csv", index=False)
    if "tactics" in results:
        results["tactics"].extra["stance_table"].to_csv(M / "selection" / "tactics_stance_vs_opponent.csv", index=False)

    # accuracy by the first training season (as Training ML/accuracy_by_train_start.csv)
    if "match" in results and results["match"].by_train_start is not None:
        bt = results["match"].by_train_start
        bt.to_csv(H / "accuracy_by_train_start.csv", index=False)
        bt.attrs["per_season"].to_csv(H / "accuracy_by_train_start_per_season.csv", index=False)
        try:
            import matplotlib
            matplotlib.use("Agg")
            import matplotlib.pyplot as plt
            fig, ax = plt.subplots(1, 2, figsize=(10, 3.6))
            ax[0].plot(bt.start_year, bt.acc_dev, "o-", label="dev")
            ax[0].plot(bt.start_year, bt.acc_test, "o-", label="test")
            ax[0].set(title="4a. Accuracy H/D/A", xlabel="mùa bắt đầu học")
            ax[1].plot(bt.start_year, bt.logloss_dev, "o-", label="dev")
            ax[1].plot(bt.start_year, bt.logloss_test, "o-", label="test")
            ax[1].set(title="4a. Log loss", xlabel="mùa bắt đầu học")
            for a in ax:
                a.grid(alpha=.3)
                a.legend()
            fig.tight_layout()
            fig.savefig(H / "accuracy_by_train_start.png", dpi=120)
            plt.close(fig)
        except ImportError:
            pass

    mf = {"trained_at": now, "features_sha256": gate.report["inputs"]["features_sha256"],
          "readiness_created_at": gate.report["created_at"], "readiness_verdict": gate.report["verdict"],
          "registry_sha256": rg.sha256(rg.READY / "feature_registry.csv"),
          "registry_decisions_sha256": rg.decisions_digest(rg.READY / "feature_registry.csv"), "splits": gate.splits,
          "module_status": {k: gate.module_status(k) for k in rg.MODULES},
          "modules": {k: {"features": r.features, "hyperparameters": r.hyperparameters, "notes": r.notes}
                      for k, r in results.items()},
          "skipped": skipped}
    (M / "model_features.json").write_text(json.dumps(mf, ensure_ascii=False, indent=2, default=str), encoding="utf-8")

    key = {"strength": ("r2", "mae", "direction_accuracy"), "style": ("mean_persistence", "identify_hit1", "identify_hit3"),
           "schedule": ("r2", "mae", "partial_corr_difficulty_points"), "match": ("log_loss", "accuracy", "rps"),
           "lineup": ("xi_correct_of_11", "baseline_prev_xi_correct_of_11", "auc"),
           "tactics": ("r2_gd_elo_only", "r2_gd_elo_plus_ovr", "partial_corr_ovr_gd_given_elo"),
           "season": ("rps", "points_mae", "naive_points_mae", "coverage_p10_p90")}
    run = {"run_name": f"system_{datetime.now():%Y%m%d_%H%M}", "trained_at": now,
           "features_csv": str(rg.DATA_DIR / "features.csv"), "features_sha256": mf["features_sha256"],
           "train_seasons": f"{common.label_season(gate.splits['train'][0])} → {common.label_season(gate.splits['train'][1])}",
           "dev_seasons": f"{common.label_season(gate.splits['dev'][0])} → {common.label_season(gate.splits['dev'][1])}",
           "test_from": common.label_season(gate.splits["test_from"]), "readiness_verdict": gate.report["verdict"],
           "modules_trained": list(results), "modules_skipped": skipped, "seconds": round(time.time() - started, 1),
           "headline_test": {k: headline(metrics, k, key[k]) for k in results}}
    (H / "run_info.json").write_text(json.dumps(run, ensure_ascii=False, indent=2, default=str), encoding="utf-8")

    card = ["# MODEL CARD - hệ thống Đánh giá đội bóng", "",
            f"- Huấn luyện: {now}; features.csv `{mf['features_sha256'][:12]}…` (readiness {gate.report['verdict']}, "
            f"{gate.report['created_at']})",
            f"- Chia: train {run['train_seasons']}, dev {run['dev_seasons']}, test từ {run['test_from']} "
            f"(config/splits.json); test chỉ đánh giá một lần, sau đó học lại trên toàn bộ dữ liệu đã có để phục vụ.",
            f"- Mô-đun bỏ qua: {skipped or 'không'}", ""]
    for k, r in results.items():
        card += [f"## {gate.module(k).get('name', MODULE_NAMES.get(k, k))} "
                 f"({gate.module_status(GATE_OF.get(k, k))})", "",
                 f"- Đầu vào: {json.dumps(r.features, ensure_ascii=False, default=str)[:600]}",
                 f"- Siêu tham số: {json.dumps({a: b for a, b in r.hyperparameters.items() if a != 'greedy'}, ensure_ascii=False, default=str)[:600]}",
                 *[f"- {n}" for n in r.notes], "", "| mô hình | chỉ số | giá trị | n |", "|---|---|---|---|",
                 *[f"| {x.model} | {x.metric} | {_num(x.value)} | {x.n} |" for x in metrics[metrics.module == k].itertuples()], ""]
    card += ["## Quyết định Y7 (mùa 2020/21 không khán giả)", "",
             "Không thêm biến thời kỳ: bài thi thử I13 của cổng readiness cho thấy `no_crowd` không giúp thắng/hòa/thua "
             "và làm tệ hơn dự đoán số bàn (influence_tests.csv), nên mô hình 4a học trên mọi mùa với cùng một bộ đặc trưng.", ""]
    (M / "MODEL_CARD.md").write_text("\n".join(card), encoding="utf-8")


def main() -> int:
    started = time.time()
    gate = rg.load("train")
    cfg = common.readiness_config()
    data = common.load_data()
    results, skipped = {}, {}
    for name, mod in TRAINERS.items():
        if not gate.module_ready(GATE_OF.get(name, name)):
            skipped[name] = gate.why_not_ready(GATE_OF.get(name, name))
            print(f"  [bỏ qua] {skipped[name]}")
            continue
        if name in ("lineup", "tactics") and data.players is None:
            skipped[name] = "chưa có data/clean/player_matches.csv (TV2: run_prepare.py)"
            continue
        t0 = time.time()
        if name == "season":
            if "match" not in results:
                skipped[name] = "4a chưa được huấn luyện"
                continue
            results[name] = mod.train(data, gate, cfg, results["match"])
        else:
            results[name] = mod.train(data, gate, cfg)
        print(f"       xong trong {time.time() - t0:.0f} s")
    write_outputs(results, skipped, gate, data, started)
    m = pd.read_csv(rg.MODELS / "test_metrics.csv")
    show = m[m.metric.isin(["r2", "mae", "direction_accuracy", "mean_persistence", "identify_hit1",
                            "partial_corr_difficulty_points", "log_loss", "accuracy", "xi_correct_of_11",
                            "baseline_prev_xi_correct_of_11", "auc", "precision_not_lose", "coverage",
                            "r2_gd_elo_only", "r2_gd_elo_plus_ovr", "partial_corr_ovr_gd_given_elo", "goals_per_10_ovr",
                            "above_expected", "doubtful_factor", "rps", "points_mae", "naive_points_mae",
                            "coverage_p10_p90", "brier_title", "brier_top4", "brier_relegation"])
             & ~m.model.str.contains("khi tự tin") | m.note.eq("ngưỡng được chọn")]
    print("\n" + show[["module", "model", "metric", "value", "n"]].round(4).to_string(index=False))
    print(f"\nwritten {rg.MODELS} (+ test_metrics.csv, predictions_test.csv, run_info.json, accuracy_by_train_start.*) "
          f"in {time.time() - started:.0f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
