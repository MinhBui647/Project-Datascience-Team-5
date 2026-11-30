"""Predict the upcoming matches (TV7) behind the serving gate.

For every upcoming match in features.csv:
  - main model if all its features are present and their sources are fresh, else the fallback model (Elo + form);
  - data_quality_flag: ok / fallback_model / low_confidence (form window < 5 matches) / model_outdated.
Writes Training ML/outputs/predictions.csv (+ appends predictions_history.csv) for the dashboard.
Usage: python "Training ML/predict.py"     exit 2 = gate closed (message says who has to fix it)
"""
from __future__ import annotations

import json
import sys
import warnings
from datetime import datetime, timedelta, timezone

import joblib
import numpy as np
import pandas as pd

import readiness_gate as rg
from train import ClipPercentile, Variant, score_table  # noqa: F401  (classes needed to unpickle models.joblib)

warnings.filterwarnings("ignore")
COLUMNS = ["match_id", "season", "date", "kickoff_time", "home_team", "away_team", "p_home", "p_draw", "p_away",
           "pred_result", "pred_home_goals", "pred_away_goals", "likeliest_score", "exp_home_goals", "exp_away_goals",
           "model_variant", "data_quality_flag", "flag_detail", "features_sha256", "readiness_verdict", "generated_at"]


def serving_plan(up: pd.DataFrame, main_feats: set, source_of: dict, stale: set, outdated: list):
    """Serving gate for each upcoming match -> (model_variant, data_quality_flag, flag_detail) lists."""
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
        if min(r.get("home_window_n5", 5), r.get("away_window_n5", 5)) < 5:
            fl.append("low_confidence")
            det.append("phong độ < 5 trận")
        variant.append("fallback" if use_fb else "main")
        flags.append(";".join(fl) or "ok")
        details.append("; ".join(det))
    return variant, flags, details


def main() -> int:
    gate = rg.load("predict")
    model_file, mf_file = rg.MODELS / "models.joblib", rg.MODELS / "model_features.json"
    if not model_file.exists():
        raise rg.GateClosed("Chưa có mô hình.\n  Người sửa: TV7 - chạy python \"Training ML/train.py\".")
    models = joblib.load(model_file)
    mf = json.loads(mf_file.read_text(encoding="utf-8"))

    # is the trained main model still allowed by the current registry? (EDA may have rejected a feature since)
    outdated = [f"{t}:{c}" for t, feats in mf["models"]["main"].items() for c in feats if not gate.allowed(c, t)]
    if outdated:
        print(f"[serve] mô hình chính dùng đặc trưng registry không còn cho phép {outdated}: dùng fallback cho mọi "
              f"trận. Người sửa: TV7 - chạy lại train.py")

    f = pd.read_csv(rg.DATA_DIR / "features.csv", low_memory=False)
    up = f[f.status.eq("upcoming")].copy()
    now = datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")
    rg.OUTPUTS.mkdir(parents=True, exist_ok=True)
    if up.empty:
        pd.DataFrame(columns=COLUMNS).to_csv(rg.OUTPUTS / "predictions.csv", index=False)
        print("[serve] features.csv không có trận sắp đá -> predictions.csv rỗng.\n"
              "        Người sửa: TV2 - vòng tới chỉ được thêm khi còn <= NEXT_ROUND_WINDOW trước giờ đá (DR-009).")
        return 0

    main_feats = set(mf["models"]["main"]["hda"]) | set(mf["models"]["main"]["goals"])
    up["model_variant"], up["data_quality_flag"], up["flag_detail"] = serving_plan(
        up, main_feats, gate.source, gate.stale_sources(), outdated)

    parts = []
    for name, d in up.groupby("model_variant"):
        P, M, lh, la = models[name].predict(d)
        res, hg, ag, lk = score_table(M, P)
        d = d.copy()
        d["p_home"], d["p_draw"], d["p_away"] = P.round(4).T
        d["pred_result"], d["pred_home_goals"], d["pred_away_goals"], d["likeliest_score"] = res, hg, ag, lk
        d["exp_home_goals"], d["exp_away_goals"] = lh.round(2), la.round(2)
        parts.append(d)
    out = pd.concat(parts).sort_values(["date", "kickoff_time"])
    out["features_sha256"] = gate.report["inputs"]["features_sha256"]
    out["readiness_verdict"] = gate.report["verdict"]
    out["generated_at"] = now
    out = out[COLUMNS]
    out.to_csv(rg.OUTPUTS / "predictions.csv", index=False)
    hist = rg.OUTPUTS / "predictions_history.csv"
    out.to_csv(hist, mode="a", header=not hist.exists(), index=False)
    print(f"[serve] {len(out)} trận -> {rg.OUTPUTS / 'predictions.csv'}; "
          f"cờ: {out.data_quality_flag.value_counts().to_dict()}")
    print(out[["date", "home_team", "away_team", "p_home", "p_draw", "p_away", "likeliest_score",
               "data_quality_flag"]].to_string(index=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
