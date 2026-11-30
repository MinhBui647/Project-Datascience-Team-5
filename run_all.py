"""Run the whole chain with one command: TV2 prepare -> TV4 readiness gate -> TV7 train (when needed) -> TV7 predict.

Usage (project root):
  python run_all.py                         pull new data, prepare, gate, train if needed, predict
  python run_all.py --skip-prepare          start from the data already in data/clean
  python run_all.py --offline --now 2026-11-21T08:00     passed to run_prepare.py (offline test run)
  python run_all.py --train                 always retrain
  python run_all.py --eda                   also regenerate the full EDA report (run_eda.py, ~30 s)
Stops at the first stage that fails and says whose stage it is; at the end prints the issues per person
(data/clean/readiness/ISSUES_TV*.md). Exit code: 0 ok, 1 a stage failed, 2 the readiness gate closed.
"""
import json
import subprocess
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent
PREPARE = ROOT / "Data integration and preprocessing" / "run_prepare.py"
EDA_DIR = ROOT / "EDA" / "reports" / "eda_matches_features"
TRAIN_DIR = ROOT / "Training ML"
READY = ROOT / "data" / "clean" / "readiness"
PREPARE_ARGS = {"--offline": 0, "--rebuild": 0, "--from-api": 0, "--now": 1}

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(errors="replace")


def run(stage, owner, script, args=()):
    print(f"\n{'#' * 78}\n# {stage}  ({owner})\n{'#' * 78}", flush=True)
    code = subprocess.run([sys.executable, script.name, *args], cwd=script.parent).returncode
    print(f"# {stage}: exit {code}", flush=True)
    return code


def need_training():
    mf = TRAIN_DIR / "models" / "model_features.json"
    if "--train" in sys.argv or not mf.exists() or not (TRAIN_DIR / "models" / "models.joblib").exists():
        return True
    if (READY / "issues.csv").exists():
        issues = pd.read_csv(READY / "issues.csv", encoding="utf-8-sig")
        return bool(issues.code.isin(["M1", "CH"]).any())     # EDA says the model uses features no longer allowed
    return False


def summary():
    if not (READY / "issues.csv").exists():
        return
    rep = json.loads((READY / "readiness_report.json").read_text(encoding="utf-8"))
    issues = pd.read_csv(READY / "issues.csv", encoding="utf-8-sig")
    print(f"\n{'=' * 78}\nREADINESS {rep['verdict']}  - việc của từng người (chi tiết: data/clean/readiness/ISSUES_<người>.md)")
    for person, g in issues.groupby("owner"):
        counts = g.severity.value_counts().to_dict()
        print(f"  {person}: " + ", ".join(f"{k} {v}" for k, v in counts.items())
              + "  | " + ", ".join(sorted(set(g[g.severity.ne('INFO')].code))))
    print("=" * 78)


def main():
    argv = sys.argv[1:]
    prep_args = []
    for i, a in enumerate(argv):
        if a in PREPARE_ARGS:
            prep_args += argv[i:i + 1 + PREPARE_ARGS[a]]
    if "--skip-prepare" not in argv:
        if run("1/4 Tích hợp & làm sạch", "TV2", PREPARE, prep_args):
            print("\nDỪNG: run_prepare.py lỗi hoặc trượt kiểm tra (QA / hợp đồng dữ liệu): xem log phía trên. "
                  "Người sửa: TV2. Các bước sau không chạy.")
            return 1
    if "--eda" in argv and run("EDA báo cáo đầy đủ", "TV4", EDA_DIR / "run_eda.py"):
        print("\nDỪNG: run_eda.py lỗi. Người sửa: TV4.")
        return 1
    gate = run("2/4 Cổng EDA readiness", "TV4", EDA_DIR / "readiness.py")
    summary()
    if gate == 1:
        print("\nDỪNG: cổng EDA kết luận FAIL. Huấn luyện / dự đoán không chạy. Xem người sửa ở bảng trên.")
        return 2
    if gate:
        print("\nDỪNG: readiness.py lỗi khi chạy. Người sửa: TV4.")
        return 1
    if need_training():
        code = run("3/4 Huấn luyện", "TV7", TRAIN_DIR / "train.py")
        if code:
            return code
        run("2b/4 Cổng EDA (cập nhật phản hồi mô hình)", "TV4", EDA_DIR / "readiness.py")
    else:
        print("\n# 3/4 Huấn luyện: bỏ qua (mô hình hiện tại vẫn hợp lệ với registry; --train để ép huấn luyện lại)")
    code = run("4/4 Dự đoán vòng tới", "TV7", TRAIN_DIR / "predict.py")
    summary()
    return code


if __name__ == "__main__":
    sys.exit(main())
