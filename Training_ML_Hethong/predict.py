"""Serve every module of the system for the running season (TV7), behind the serving gate.

Writes Training_ML_Hethong/outputs/:
    strength_current.csv     1. tầm thật of each club, projected points / rank, verdict
    style_profiles.csv       2. style of each club vs clubs of the same strength, axes, most similar team-seasons
    schedule_difficulty.csv  3. difficulty of the next 5 matches, rank 1-20, expected points
    predictions.csv          4a. upcoming matches: conclusion, H/D/A, score (+ appended to predictions_history.csv)
    pair_predictions.csv     4a. any two clubs of the season (380 ordered pairs), same model and rules (pairs.py)
    season_simulation.csv    6. title / top 4 / relegation chances, final points and rank (+ season_rank_probs.csv)
    lineup_predictions.csv   4b. next match of every club: probability to start, absences (+ lineup_history.csv)
    tactics_recommendations.csv 4c. best available XI, replacements, formation for the opponent
    track_record.csv         5. how often the system was right (published only from track.min_resolved matches)
A module the gate marks NOT_READY, or that was not trained, is skipped with the reason.
Usage: python Training_ML_Hethong/predict.py     exit 2 = gate closed
"""
from __future__ import annotations

import json
import sys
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
import m5_track
import m6_season
import output_schema
import pairs
import preview_dashboard
import readiness_gate as rg
from m2_style import StyleModel  # noqa: F401  (classes needed to unpickle models.joblib)
from m4a_match import ClipPercentile, Variant  # noqa: F401
from m4c_tactics import OVR  # noqa: F401

warnings.filterwarnings("ignore")


def _write(df: pd.DataFrame, name: str, stamp: dict, history: str | None = None) -> None:
    df = df.assign(**stamp)
    df.to_csv(rg.OUTPUTS / name, index=False)
    if history and len(df):
        hist = rg.OUTPUTS / history
        old_cols = pd.read_csv(hist, nrows=0).columns.tolist() if hist.exists() else None
        if old_cols is None or old_cols == df.columns.tolist():
            df.to_csv(hist, mode="a", header=old_cols is None, index=False)
        else:                   # columns changed (new output column): rewrite once with the union, old rows keep NaN
            old = pd.read_csv(hist, low_memory=False)
            pd.concat([old, df], ignore_index=True).to_csv(hist, index=False)
    print(f"[serve] {name}: {len(df)} dòng")


def main() -> int:
    gate = rg.load("predict")
    model_file = rg.MODELS / "models.joblib"
    if not model_file.exists():
        raise rg.GateClosed("Chưa có mô hình hệ thống.\n  Người sửa: TV7 - chạy python Training_ML_Hethong/train.py")
    models = joblib.load(model_file)
    mf = json.loads((rg.MODELS / "model_features.json").read_text(encoding="utf-8"))
    data = common.load_data()
    cfg = common.readiness_config()
    rg.OUTPUTS.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")
    stamp = {"features_sha256": gate.report["inputs"]["features_sha256"], "readiness_verdict": gate.report["verdict"],
             "generated_at": now}

    def ready(name: str) -> bool:
        if not gate.module_ready(name):
            print(f"[serve] bỏ qua {gate.why_not_ready(name)}")
            return False
        if name != "track" and name not in models:
            print(f"[serve] bỏ qua {name}: chưa huấn luyện (TV7 chạy train.py)")
            return False
        return True

    if ready("strength"):
        _write(m1_strength.predict(models["strength"], data), "strength_current.csv", stamp)
    if ready("style"):
        _write(m2_style.predict(models["style"], data), "style_profiles.csv", stamp)
    if ready("schedule"):
        sched = m3_schedule.predict(models["schedule"], data)
        if sched.empty:
            print("[serve] schedule: không có trận sắp đá trong features.csv -> bỏ qua ghi schedule_difficulty.csv.")
        else:
            _write(sched, "schedule_difficulty.csv", stamp)
    if ready("match"):
        out = m4a_match.predict(models["match"], data, gate, mf["modules"]["match"]["features"])
        if out.empty:
            print("[serve] features.csv không có trận sắp đá. Người sửa: TV2 - cửa sổ 5 vòng (UPCOMING_ROUNDS).")
        else:
            _write(out, "predictions.csv", stamp, "predictions_history.csv")
            print(out[["date", "home_team", "away_team", "conclusion", "likeliest_score", "data_quality_flag"]]
                  .head(12).to_string(index=False))
        pairs_out = pairs.predict_pairs(models["match"], data, gate, mf["modules"]["match"]["features"])
        _write(pairs_out, "pair_predictions.csv", stamp)
        print(f"[serve] cặp đấu bất kỳ: {len(pairs_out)} cặp có thứ tự, dữ liệu đến {pairs_out.data_as_of.iloc[0]}; "
              f"{int(pairs_out.model_variant.eq('fallback').sum())} cặp dùng mô hình dự phòng")
        if "season" in models:
            sim, ranks = m6_season.predict(models["season"], models["match"], data)
            _write(sim, "season_simulation.csv", stamp)
            _write(ranks, "season_rank_probs.csv", stamp)
            print(sim[["team", "points", "exp_points", "p_title", "p_top4", "p_relegation"]].head(8).to_string(index=False))
    lineup = None
    if ready("lineup") and data.players is not None:
        lineup = m4b_lineup.predict(models["lineup"], data)
        if lineup.empty:
            print("[serve] lineup: không có trận sắp đá -> bỏ qua ghi lineup_predictions.csv.")
        else:
            _write(lineup, "lineup_predictions.csv", stamp, "lineup_history.csv")
    if ready("lineup") and "tactics" in models and data.players is not None:
        tac = m4c_tactics.predict(models["tactics"], data, lineup)
        if tac.empty:
            print("[serve] tactics: không có trận sắp đá -> bỏ qua ghi tactics_recommendations.csv.")
        else:
            _write(tac, "tactics_recommendations.csv", stamp)
            changed = tac[tac.formation_changed]
            print(f"[serve] chiến thuật: {len(changed)}/{len(tac)} đội nên đổi sơ đồ")
            for r in tac.head(6).itertuples():
                print(f"   {r.team:18s} vs {r.opponent:18s} {r.usual_formation} -> {r.recommended_formation}: {r.explanation[:160]}")
    if ready("track"):
        tr = m5_track.summary(data.matches, data.players, cfg.get("track", {}).get("min_resolved", 30))
        _write(tr, "track_record.csv", stamp)
    problems = output_schema.check(rg.OUTPUTS)
    if problems:
        print("[serve] CẢNH BÁO hợp đồng đầu ra cho TV6 (output_schema.py) không khớp file:\n  " + "\n  ".join(problems))
    output_schema.write_markdown(rg.HERE / "OUTPUTS.md")
    print("[serve] OUTPUTS.md: từ điển cột cho TV6 đã cập nhật")
    preview_dashboard.main()
    return 0


if __name__ == "__main__":
    sys.exit(main())
