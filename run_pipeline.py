"""
run_pipeline.py — Master Integration & Verification Pipeline (Team Member #9)
Project: English Premier League Match Outcome & Score Prediction (2000/01 – 2026/27)
Author : Đỗ Lê Hoàng (202416208) — Project Integration & Reporting

Chức năng:
  1. [Stage 0] Đồng bộ dữ liệu sạch từ Hugging Face Hub về local (clean/ và data/clean/).
  2. [Stage 1] Chạy kiểm định chất lượng dữ liệu (Member 2 - validate.py: 124 bài kiểm tra).
  3. [Stage 2] Chạy khám phá dữ liệu & kiểm toán độc lập (Member 4 - run_eda.py: 254 kiểm tra, 16 biểu đồ, 98 đặc trưng, 9 giả thuyết).
  4. [Stage 3] Chạy phân tích mạng lưới & trích xuất đặc trưng đồ thị (Member 5 - Link Analysis: 9 cột gr_*, 6 bài kiểm thử tự động).
  5. [Stage 4] Hợp nhất bảng đặc trưng tổng (Master Feature Table = features.csv + 9 cột gr_*) -> clean/master_features.csv.
  6. [Stage 5] Huấn luyện & đánh giá mô hình dự đoán (Member 7 - modeling.train_eval), xuất predictions_test.csv & final_models.joblib,
               kiểm tra Data Contracts cho Member 8 (Evaluation) và Member 6 (Dashboard).
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent
CLEAN_DIR = ROOT / "clean"
DATA_CLEAN_DIR = ROOT / "data" / "clean"
EDA_DIR = ROOT / "reports" / "eda_matches_features"
LINK_DIR = ROOT / "link_analysis"
OUTPUTS_DIR = ROOT / "outputs"
HANDOVER_DIR = CLEAN_DIR / "modeling_outputs"
HF_REPO = "Toibinguz/epl-premier-league-dataset"

GRAPH_FEATURE_COLS = [
    "gr_pagerank_home",
    "gr_pagerank_away",
    "gr_pagerank_log_ratio",
    "gr_common_opp_diff",
    "gr_common_opp_n",
    "gr_trans2_diff",
    "gr_h2h_share",
    "gr_h2h_gd",
    "gr_h2h_weight",
]

PREDICTIONS_TEST_CONTRACT_COLS = [
    "match_id",
    "season",
    "date",
    "home_team",
    "away_team",
    "p_home",
    "p_draw",
    "p_away",
    "pred_result",
    "pred_home_goals",
    "pred_away_goals",
    "likeliest_score",
    "exp_home_goals",
    "exp_away_goals",
    "true_result",
    "true_score",
]


def banner(title: str) -> None:
    print("\n" + "=" * 80)
    print(f"  {title}")
    print("=" * 80)


def stage0_sync_clean_from_hf(force: bool = False) -> None:
    banner("STAGE 0: ĐỒNG BỘ DỮ LIỆU TỪ HUGGING FACE HUB & ĐỒNG NHẤT THƯ MỤC")
    CLEAN_DIR.mkdir(parents=True, exist_ok=True)
    DATA_CLEAN_DIR.mkdir(parents=True, exist_ok=True)

    required = ["matches.csv", "features.csv", "features_report.json", "source_manifest.json"]
    missing = [f for f in required if not (CLEAN_DIR / f).exists()]

    if force or missing:
        print(f"[*] Đang tải thư mục clean/ từ Hugging Face ({HF_REPO})...")
        api_url = f"https://huggingface.co/api/datasets/{HF_REPO}/tree/main/clean"
        with urllib.request.urlopen(api_url, timeout=20) as req:
            files = json.loads(req.read().decode("utf-8"))
        for f in files:
            if f.get("type") == "file":
                rel_path = f["path"]
                dl_url = f"https://huggingface.co/datasets/{HF_REPO}/resolve/main/{rel_path}"
                dest = ROOT / rel_path
                dest.parent.mkdir(parents=True, exist_ok=True)
                tmp_dest = dest.with_name(dest.name + ".tmp")
                print(f"    -> Tải {rel_path} ({f.get('size', 0):,} bytes)")
                try:
                    with urllib.request.urlopen(dl_url, timeout=30) as resp, open(tmp_dest, "wb") as out_f:
                        shutil.copyfileobj(resp, out_f)
                    os.replace(tmp_dest, dest)
                except Exception:
                    if tmp_dest.exists():
                        tmp_dest.unlink(missing_ok=True)
                    raise
    else:
        print("[+] Dữ liệu trong clean/ đã đầy đủ.")

    # Đồng bộ sang data/clean/ để tương thích với Data integration and preprocessing/integrate.py
    count = 0
    for item in CLEAN_DIR.glob("*"):
        if item.is_file():
            target = DATA_CLEAN_DIR / item.name
            tmp_target = target.with_name(target.name + ".tmp")
            shutil.copy2(item, tmp_target)
            os.replace(tmp_target, target)
            count += 1
    print(f"[+] Đã đồng bộ 1-1 giữa clean/ và data/clean/ ({count} files).")


def run_cmd(cmd: list[str], cwd: Path = ROOT) -> None:
    print(f"[*] Thực thi: {' '.join(cmd)}")
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    res = subprocess.run(cmd, cwd=str(cwd), env=env)
    if res.returncode != 0:
        raise RuntimeError(f"Lệnh thất bại với mã lỗi {res.returncode}: {' '.join(cmd)}")


def stage1_validate_data_integration() -> None:
    banner("STAGE 1: KIỂM ĐỊNH TÍCH HỢP & TIỀN XỬ LÝ DỮ LIỆU (THÀNH VIÊN 2)")
    run_cmd([sys.executable, str(ROOT / "Data integration and preprocessing" / "validate.py")])
    if (DATA_CLEAN_DIR / "qa_report.json").exists():
        shutil.copy2(DATA_CLEAN_DIR / "qa_report.json", CLEAN_DIR / "qa_report.json")


def stage2_run_eda() -> None:
    banner("STAGE 2: PHÂN TÍCH KHÁM PHÁ DỮ LIỆU & KIỂM TOÁN ĐỘC LẬP (THÀNH VIÊN 4)")
    run_cmd([sys.executable, str(EDA_DIR / "run_eda.py")])


def stage3_run_link_analysis() -> None:
    banner("STAGE 3: PHÂN TÍCH MẠNG LƯỚI ĐỐI ĐẦU & ĐẶC TRƯNG ĐỒ THỊ (THÀNH VIÊN 5)")
    matches_path = CLEAN_DIR / "matches.csv"
    graph_out = LINK_DIR / "results" / "graph_features_matches.csv"
    run_cmd([
        sys.executable,
        str(LINK_DIR / "src" / "build_graph_features.py"),
        "--dataset", str(matches_path),
        "--out", str(graph_out),
        "--selftest",
    ])
    run_cmd([
        sys.executable,
        str(LINK_DIR / "src" / "network_analysis.py"),
        "--matches", str(matches_path),
        "--out", str(LINK_DIR / "results"),
        "--figures", str(LINK_DIR / "figures"),
    ])
    run_cmd([sys.executable, str(LINK_DIR / "tests" / "test_graph_features.py")])


def stage4_build_master_feature_table() -> dict:
    banner("STAGE 4: HỢP NHẤT BẢNG ĐẶC TRƯNG TỔNG (MASTER FEATURE TABLE - THÀNH VIÊN 9)")
    matches = pd.read_csv(CLEAN_DIR / "matches.csv", low_memory=False)
    features = pd.read_csv(CLEAN_DIR / "features.csv", low_memory=False)
    graph = pd.read_csv(LINK_DIR / "results" / "graph_features_matches.csv", low_memory=False)

    assert len(matches) == len(features) == len(graph), (
        f"Lệch số dòng: matches={len(matches)}, features={len(features)}, graph={len(graph)}"
    )
    assert set(matches["match_id"]) == set(features["match_id"]) == set(graph["match_id"]), (
        "Tập khóa match_id không khớp tuyệt đối giữa matches, features và graph_features!"
    )

    target_cols = ["home_goals", "away_goals", "result"]
    base_cols = [c for c in features.columns if c not in target_cols]

    merged = features[base_cols].merge(
        graph[["match_id"] + GRAPH_FEATURE_COLS],
        on="match_id",
        how="inner",
        validate="one_to_one",
    ).merge(
        features[["match_id"] + target_cols],
        on="match_id",
        how="inner",
        validate="one_to_one",
    )

    out_master = CLEAN_DIR / "master_features.csv"
    merged.to_csv(out_master, index=False)
    shutil.copy2(out_master, DATA_CLEAN_DIR / "master_features.csv")

    summary = {
        "n_rows": int(len(merged)),
        "n_played": int((merged["status"] == "played").sum()),
        "n_upcoming": int((merged["status"] == "upcoming").sum()),
        "matches_cols": int(matches.shape[1]),
        "features_cols": int(features.shape[1]),
        "graph_feature_cols": len(GRAPH_FEATURE_COLS),
        "master_features_cols": int(merged.shape[1]),
        "total_candidate_predictors": int(len(base_cols) - 12 + len(GRAPH_FEATURE_COLS)),
        "seasons_count": int(merged["season"].nunique()),
        "first_date": str(merged["date"].min()),
        "last_date": str(merged["date"].max()),
        "output_path": str(out_master.relative_to(ROOT)),
    }
    print(f"[+] Đã xuất bảng đặc trưng hợp nhất: {out_master}")
    print(f"    - Số dòng : {summary['n_rows']:,} trận ({summary['seasons_count']} mùa, {summary['first_date']} -> {summary['last_date']})")
    print(f"    - Số cột  : {summary['master_features_cols']} cột (12 định danh + {summary['total_candidate_predictors']} đặc trưng trước trận + 3 nhãn)")
    return summary


def stage5_run_modeling_and_verify_contracts(skip_modeling: bool = False, full_modeling: bool = False) -> dict:
    banner("STAGE 5: MÔ HÌNH HÓA DỰ ĐOÁN (TV7) & KIỂM ĐỊNH GIAO TIẾP CHO TV8, TV6")
    status = {
        "member_7_modeling_ready": False,
        "member_8_evaluation_ready": (ROOT / "evaluation").exists(),
        "member_6_dashboard_ready": (ROOT / "dashboard").exists(),
        "latest_run_dir": None,
        "predictions_test_rows": 0,
        "final_model_joblib_saved": False,
    }

    if not skip_modeling:
        cmd = [sys.executable, "-m", "modeling.train_eval", "--features", str(CLEAN_DIR / "features.csv")]
        if not full_modeling:
            cmd.append("--skip-experiments")
        run_cmd(cmd)

    # Tìm thư mục outputs/run_* mới nhất
    run_dirs = sorted([p for p in OUTPUTS_DIR.glob("run_*") if p.is_dir()], key=lambda p: p.stat().st_mtime)
    if not run_dirs:
        print("[!] Không tìm thấy kết quả chạy trong outputs/run_*. Chạy lại mà không đặt --skip-modeling.")
        return status

    latest = run_dirs[-1]
    status["latest_run_dir"] = str(latest.relative_to(ROOT))
    HANDOVER_DIR.mkdir(parents=True, exist_ok=True)

    # Đồng bộ các file bàn giao cốt lõi sang clean/modeling_outputs/ cho TV8 & TV6
    key_files = [
        "predictions_test.csv",
        "predictions.csv",
        "test_metrics.csv",
        "hypothesis_tests.csv",
        "hypothesis_tests.png",
        "blend_weight.png",
        "hda_rate_by_season.png",
        "reliability_test.png",
        "final_models.joblib",
        "run_info.json",
    ]
    copied = []
    for fname in key_files:
        src = latest / fname
        if src.exists():
            shutil.copy2(src, HANDOVER_DIR / fname)
            copied.append(fname)

    # Kiểm định Data Contract trên predictions_test.csv
    pred_test_path = HANDOVER_DIR / "predictions_test.csv"
    if not pred_test_path.exists():
        raise FileNotFoundError(f"Thiếu file bắt buộc: {pred_test_path}")

    pred_df = pd.read_csv(pred_test_path)
    missing_cols = [c for c in PREDICTIONS_TEST_CONTRACT_COLS if c not in pred_df.columns]
    if missing_cols:
        raise ValueError(f"predictions_test.csv thiếu cột theo Data Contract: {missing_cols}")

    prob_sum_ok = (pred_df[["p_home", "p_draw", "p_away"]].sum(axis=1) - 1.0).abs().max() < 0.005
    if not prob_sum_ok:
        raise ValueError("Tổng xác suất p_home + p_draw + p_away trong predictions_test.csv không bằng 1!")

    joblib_ok = (HANDOVER_DIR / "final_models.joblib").exists()
    status["member_7_modeling_ready"] = True
    status["predictions_test_rows"] = int(len(pred_df))
    status["final_model_joblib_saved"] = joblib_ok

    print(f"[+] Đã đồng bộ {len(copied)} file đầu ra TV7 vào {HANDOVER_DIR.relative_to(ROOT)}/:")
    print(f"    {', '.join(copied)}")
    print(f"[+] Data Contract predictions_test.csv PASSED ({len(pred_df):,} trận test, tổng xác suất H+D+A = 1.0).")
    print(f"[+] Artifact mô hình cho Dashboard (final_models.joblib): {'SẴN SÀNG ✅' if joblib_ok else 'CHƯA CÓ ❌'}")

    if not status["member_8_evaluation_ready"]:
        print("[i] Chưa có thư mục evaluation/ từ TV8 (Lưu Hoàng Phương) — đã chuẩn bị sẵn gói đầu vào trong clean/modeling_outputs/.")
    if not status["member_6_dashboard_ready"]:
        print("[i] Chưa có thư mục dashboard/ từ TV6 (Hồ Viết Mạnh) — đã chuẩn bị sẵn matches.csv, master_features.csv, link_analysis/results/ và final_models.joblib.")

    return status


def main() -> int:
    parser = argparse.ArgumentParser(description="Master End-to-End Integration Pipeline (Team 5)")
    parser.add_argument("--force-sync", action="store_true", help="Tải lại toàn bộ thư mục clean/ từ Hugging Face")
    parser.add_argument("--skip-eda", action="store_true", help="Bỏ qua bước vẽ lại 16 biểu đồ EDA")
    parser.add_argument("--skip-link", action="store_true", help="Bỏ qua bước chạy lại Link Analysis")
    parser.add_argument("--skip-modeling", action="store_true", help="Bỏ qua bước huấn luyện lại mô hình TV7 (chỉ kiểm tra output hiện có)")
    parser.add_argument("--full-modeling", action="store_true", help="Chạy luôn 2 thử nghiệm phụ (odds & train start year) của TV7")
    args = parser.parse_args()

    t0 = time.time()
    stage0_sync_clean_from_hf(force=args.force_sync)
    stage1_validate_data_integration()
    if not args.skip_eda:
        stage2_run_eda()
    if not args.skip_link:
        stage3_run_link_analysis()
    master_summary = stage4_build_master_feature_table()
    downstream_status = stage5_run_modeling_and_verify_contracts(
        skip_modeling=args.skip_modeling,
        full_modeling=args.full_modeling,
    )

    report_path = CLEAN_DIR / "integration_pipeline_report.json"
    final_report = {
        "pipeline_status": "PASSED",
        "elapsed_seconds": round(time.time() - t0, 2),
        "master_feature_table": master_summary,
        "downstream_modules": downstream_status,
    }
    report_path.write_text(json.dumps(final_report, ensure_ascii=False, indent=2), encoding="utf-8")

    banner(f"HOÀN TẤT TÍCH HỢP TOÀN DỰ ÁN TRONG {final_report['elapsed_seconds']} GIÂY! ✅")
    return 0


if __name__ == "__main__":
    sys.exit(main())
