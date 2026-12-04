"""Run the whole chain with one command: TV2 prepare -> TV4 readiness gate -> TV7 train (when needed) -> TV7 predict
-> TV7 system (Training_ML_Hethong: 6 modules for the web, train when the gate's decisions changed, then predict).

Usage (project root):
  python run_all.py                         pull new data, prepare, gate, train if needed, predict, system for the web
  python run_all.py --skip-prepare          start from the data already in data/clean
  python run_all.py --offline --now 2026-11-21T08:00     passed to run_prepare.py (offline test run)
  python run_all.py --train                 always retrain (Training ML and Training_ML_Hethong)
  python run_all.py --evaluate              also run Training_ML_Hethong/evaluate_system.py (~8 min; --quick-eval ~2 min)
  python run_all.py --eda                   also regenerate the full EDA report (run_eda.py, ~30 s)
Optional side branches (run after the main chain, on the fresh data/clean; they never change its exit code):
  python run_all.py --check-raw             check_raw_storage.py: source files vs TV3 Raw Storage (needs raw-storage/ + internet, ~1-2 min)
  python run_all.py --link                  Link Analysis: graph features gr_* (+ leakage selftest) and network figures (~20 s)
  python run_all.py --link --link-eval      ... plus evaluate.py: model with / without gr_* (~25 min)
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
READINESS_DIR = ROOT / "Readiness"
TRAIN_DIR = ROOT / "Training ML"
SYSTEM_DIR = ROOT / "Training_ML_Hethong"
READY = ROOT / "data" / "clean" / "readiness"
CLEAN = ROOT / "data" / "clean"
RAW_CHECK = ROOT / "Data integration and preprocessing" / "check_raw_storage.py"
RAW_STORAGE = ROOT / "raw-storage"
LINK_DIR = ROOT / "Link Analysis" / "link_analysis"
PREPARE_ARGS = {"--offline": 0, "--rebuild": 0, "--from-api": 0, "--now": 1}

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(errors="replace")


def run(stage, owner, script, args=(), cwd=None):
    """Run `script` (path relative to cwd, default its own folder) with the current Python; return the exit code."""
    print(f"\n{'#' * 78}\n# {stage}  ({owner})\n{'#' * 78}", flush=True)
    cwd = cwd or script.parent
    code = subprocess.run([sys.executable, str(Path(script).relative_to(cwd)), *args], cwd=cwd).returncode
    print(f"# {stage}: exit {code}", flush=True)
    return code


def side_branches(argv):
    """Optional stages outside the main chain. Failures are reported, never raised: no later stage reads their output."""
    report = []
    if "--check-raw" in argv:
        if not RAW_STORAGE.is_dir():
            report.append(("Đối chiếu Raw Storage (TV3)", "BỎ QUA: chưa clone repo raw-storage/ vào thư mục dự án"))
        else:
            code = run("Phụ: đối chiếu Raw Storage", "TV2 + TV3", RAW_CHECK)
            report.append(("Đối chiếu Raw Storage (TV3)", "OK -> data/clean/raw_storage_check.json" if code == 0
                           else f"LỖI exit {code} (mạng / Hugging Face / raw-storage): luồng chính không bị ảnh hưởng"))
    if "--link" in argv and not LINK_DIR.is_dir():
        report.append(("Link Analysis", "BỎ QUA: chưa clone repo Link Analysis vào 'Link Analysis/link_analysis/'"))
    elif "--link" in argv:
        matches, features = str(CLEAN / "matches.csv"), str(CLEAN / "features.csv")
        src = LINK_DIR / "src"
        (LINK_DIR / "results").mkdir(exist_ok=True)
        (LINK_DIR / "figures").mkdir(exist_ok=True)
        steps = [("Phụ: Link Analysis 1 - đặc trưng gr_* + selftest rò rỉ", src / "build_graph_features.py",
                  ["--dataset", matches, "--out", "results/graph_features_matches.csv", "--selftest"]),
                 ("Phụ: Link Analysis 2 - phân tích mạng lưới + hình 1-3", src / "network_analysis.py",
                  ["--matches", matches, "--out", "results", "--figures", "figures"])]
        if "--link-eval" in argv:
            steps.append(("Phụ: Link Analysis 3 - đánh giá có / không có gr_* (~25 phút)", src / "evaluate.py",
                          ["--features", features, "--graph", "results/graph_features_matches.csv"]))
        for stage, script, args in steps:
            code = run(stage, "Link Analysis", script, args, cwd=LINK_DIR)
            if code:
                report.append(("Link Analysis", f"LỖI ở {script.name} (exit {code}); các bước Link Analysis sau bị bỏ qua"))
                break
        else:
            report.append(("Link Analysis", f"OK ({len(steps)} bước) -> Link Analysis/link_analysis/results/, figures/"
                           + ("" if "--link-eval" in argv else "; thêm --link-eval để chạy lại đánh giá")))
    if report:
        print(f"\n{'=' * 78}\nNHÁNH PHỤ (không ảnh hưởng mã thoát của luồng chính)")
        for name, status in report:
            print(f"  {name}: {status}")
        print("=" * 78)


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
    if rep.get("modules"):
        print("Mô-đun của hệ thống:")
        for m in rep["modules"].values():
            wait = f"  (chờ {', '.join(m.get('waiting_on', []))})" if m.get("waiting_on") else ""
            print(f"  {m['name']:26s} {m['status']}{wait}")
    print("=" * 78)


def main():
    argv = sys.argv[1:]
    prep_args = []
    for i, a in enumerate(argv):
        if a in PREPARE_ARGS:
            prep_args += argv[i:i + 1 + PREPARE_ARGS[a]]
    if "--skip-prepare" not in argv:
        if run("1/6 Tích hợp & làm sạch", "TV2", PREPARE, prep_args):
            print("\nDỪNG: run_prepare.py lỗi hoặc trượt kiểm tra (QA / hợp đồng dữ liệu): xem log phía trên. "
                  "Người sửa: TV2. Các bước sau (kể cả nhánh phụ) không chạy.")
            return 1
    code = main_chain(argv)             # gate / train / predict; data/clean is valid whatever they return
    side_branches(argv)
    return code


def main_chain(argv):
    if "--eda" in argv and run("EDA báo cáo đầy đủ", "TV4", EDA_DIR / "run_eda.py"):
        print("\nDỪNG: run_eda.py lỗi. Người sửa: TV4.")
        return 1
    gate = run("2/6 Cổng EDA readiness", "TV4", READINESS_DIR / "readiness.py")
    summary()
    if gate == 1:
        print("\nDỪNG: cổng EDA kết luận FAIL. Huấn luyện / dự đoán không chạy. Xem người sửa ở bảng trên.")
        return 2
    if gate:
        print("\nDỪNG: readiness.py lỗi khi chạy. Người sửa: TV4.")
        return 1
    if need_training():
        code = run("3/6 Huấn luyện (Training ML)", "TV7", TRAIN_DIR / "train.py")
        if code:
            return code
        run("2b/6 Cổng EDA (cập nhật phản hồi mô hình)", "TV4", READINESS_DIR / "readiness.py")
    else:
        print("\n# 3/6 Huấn luyện (Training ML): bỏ qua (mô hình hiện tại vẫn hợp lệ với registry; --train để ép huấn luyện lại)")
    code = run("4/6 Dự đoán vòng tới (Training ML)", "TV7", TRAIN_DIR / "predict.py")
    if code:
        summary()
        return code
    code = system_chain(argv)
    summary()
    return code


def need_system_training(argv):
    """Retrain the system only when the gate's decisions changed: new match days alone do not need it (serving
    already uses the fresh features.csv). Returns (bool, reason)."""
    models = SYSTEM_DIR / "models"
    if "--train" in argv:
        return True, "--train"
    if not (models / "models.joblib").exists() or not (models / "model_features.json").exists():
        return True, "chưa có mô hình"
    sys.path.insert(0, str(SYSTEM_DIR))
    import readiness_gate as srg
    trained = json.loads((models / "model_features.json").read_text(encoding="utf-8"))
    registry = READY / "feature_registry.csv"
    now = srg.decisions_digest(registry)
    before = trained.get("registry_decisions_sha256")
    if before is None:          # models trained before this field existed: same registry file = same decisions
        before = now if trained.get("registry_sha256") == srg.sha256(registry) else "?"
    if before != now:
        return True, "quyết định của cổng (trạng thái / phạm vi / điều kiện cột) đã đổi"
    rep = json.loads((READY / "readiness_report.json").read_text(encoding="utf-8"))
    status_now = {k: v.get("status") for k, v in rep.get("modules", {}).items()}
    changed = [k for k, s in trained.get("module_status", {}).items() if status_now.get(k, s) != s]
    if changed:
        return True, f"trạng thái mô-đun đổi: {changed}"
    return False, ""


def system_chain(argv):
    """Training_ML_Hethong: the 6 modules behind the web (TV6 reads Training_ML_Hethong/outputs/)."""
    retrain, why = need_system_training(argv)
    if retrain:
        print(f"\n# Huấn luyện lại hệ thống vì: {why}")
        code = run("5/6 Huấn luyện hệ thống (6 mô-đun, ~15 phút)", "TV7", SYSTEM_DIR / "train.py")
        if code:
            print("\nDỪNG: Training_ML_Hethong/train.py lỗi. Người sửa: TV7. Kết quả của Training ML ở trên vẫn hợp lệ.")
            return code
    else:
        print("\n# 5/6 Huấn luyện hệ thống: bỏ qua (quyết định của cổng và trạng thái mô-đun không đổi; --train để ép)")
    code = run("6/6 Dự đoán hệ thống cho web", "TV7", SYSTEM_DIR / "predict.py")
    if code:
        print("\nDỪNG: Training_ML_Hethong/predict.py lỗi. Người sửa: TV7. TV6 vẫn đọc được outputs/ của lần chạy trước.")
        return code
    if "--evaluate" in argv:
        args = ["--quick"] if "--quick-eval" in argv else []
        code = run("Phụ: kiểm chứng 4a cho web (~8 phút, --quick-eval ~2 phút)", "TV7", SYSTEM_DIR / "evaluate_system.py", args)
    return code


if __name__ == "__main__":
    sys.exit(main())
