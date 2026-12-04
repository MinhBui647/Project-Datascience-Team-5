"""Training / serving side of the EDA readiness gate (TV7).

Reads data/clean/readiness/ (written by TV4's readiness.py, shipped to Hugging Face by TV2's upload.py) and refuses
to train or predict when the data is not approved, saying WHO has to fix WHAT. Used by train.py and predict.py.
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
DATA_DIR = Path(os.environ.get("EPL_DATA_DIR", PROJECT / "data" / "clean"))
READY = DATA_DIR / "readiness"
CONFIG = PROJECT / "config"
MODELS = Path(os.environ.get("EPL_MODELS_DIR", HERE / "models"))
OUTPUTS = Path(os.environ.get("EPL_OUTPUTS_DIR", HERE / "outputs"))
PEOPLE = {"TV1": "Thu thập dữ liệu (crawler)", "TV2": "Tích hợp & làm sạch", "TV4": "EDA & cổng readiness",
          "TV6": "Web / dashboard", "TV7": "Huấn luyện mô hình"}

if hasattr(sys.stdout, "reconfigure"):              # Windows console (cp1252) cannot print Vietnamese text
    sys.stdout.reconfigure(errors="replace")


class GateClosed(SystemExit):
    """Raised (exit code 2) when training / prediction must not run; the message names the owner."""

    def __init__(self, message: str):
        print("\n" + "=" * 78 + "\nREADINESS GATE CLOSED\n" + message + "\n" + "=" * 78)
        super().__init__(2)


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class Gate:
    def __init__(self, report: dict, registry: pd.DataFrame, issues: pd.DataFrame, splits: dict):
        self.report, self.registry, self.issues, self.splits = report, registry, issues, splits
        use = registry[registry.role.eq("model_input")]
        self.status = dict(zip(use.feature, use.status))
        self.scope = dict(zip(use.feature, use.target_scope))
        self.condition = dict(zip(use.feature, use.condition.fillna("")))
        self.source = dict(zip(registry.feature, registry.source.fillna("")))
        self.modules = report.get("modules", {})

    def module_status(self, module: str) -> str:
        """READY / READY_WITH_CONDITIONS / NOT_READY for a system module (strength, style, schedule, match, lineup, track)."""
        return self.modules.get(module, {}).get("status", "NOT_READY")

    def module_features(self, module: str):
        """Attributes the gate approved for a module (list, or {target: list} for 'match')."""
        return self.modules.get(module, {}).get("features", [])

    def allowed(self, feature: str, target: str) -> bool:
        return self.status.get(feature) in ("approved", "conditional") and \
            self.scope.get(feature) in (target, "both")

    def filter(self, candidates: list[str], target: str) -> tuple[list[str], list[str], dict[str, str]]:
        """-> (approved, conditional usable after a dev check, dropped {feature: reason})."""
        approved, conditional, dropped = [], [], {}
        for c in candidates:
            if not self.allowed(c, target):
                dropped[c] = f"{self.status.get(c, 'không có trong registry')} cho {target}"
            elif self.status[c] == "approved":
                approved.append(c)
            elif any(k in self.condition[c] for k in ("train_from", "source_fresh", "_n5>=")):
                dropped[c] = f"conditional cần mô hình riêng: {self.condition[c]}"
            else:
                conditional.append(c)
        return approved, conditional, dropped

    def stale_sources(self) -> set[str]:
        fresh_file = DATA_DIR / "source_freshness.json"
        if not fresh_file.exists():
            return set()
        fresh = json.loads(fresh_file.read_text(encoding="utf-8"))
        return {s for s, v in fresh.get("sources", {}).items() if v.get("stale")}


def _issues_for(issues: pd.DataFrame, person: str) -> pd.DataFrame:
    if issues.empty:
        return issues
    notify = issues.notify.fillna("").str.split(",").apply(lambda v: person in v)
    return issues[issues.owner.eq(person) | notify]


def load(stage: str = "train") -> Gate:
    """Open the gate or raise GateClosed. stage = 'train' or 'predict' (only changes the messages)."""
    rep_file = READY / "readiness_report.json"
    if not rep_file.exists():
        raise GateClosed(f"Chưa có {rep_file}.\n  Người sửa: TV4 (EDA) - chạy "
                         f"Readiness/readiness.py (hoặc python run_all.py).")
    rep = json.loads(rep_file.read_text(encoding="utf-8"))
    features_csv = DATA_DIR / "features.csv"
    if sha256(features_csv) != rep["inputs"]["features_sha256"]:
        raise GateClosed(
            "features.csv khác bản EDA đã duyệt (SHA256 lệch).\n"
            "  Thường gặp nhất: TV2 vừa chạy lại run_prepare.py có trận mới -> TV4 chạy lại readiness.py "
            "(python run_all.py làm cả hai).\n"
            "  Nếu không ai chạy lại pipeline: file đã bị sửa tay hoặc tải thiếu -> tải lại cả thư mục clean/.\n"
            "  Người sửa: TV4 (chạy lại cổng) / TV2 (nếu dữ liệu sai).")
    issues = pd.read_csv(READY / "issues.csv", encoding="utf-8-sig") if (READY / "issues.csv").exists() \
        else pd.DataFrame(columns=["code", "severity", "owner", "notify", "detail", "action"])
    if rep["verdict"] == "FAIL":
        block = issues[issues.severity.eq("BLOCK")]
        lines = [f"Cổng EDA kết luận FAIL: không {'huấn luyện' if stage == 'train' else 'dự đoán'}."]
        for owner, g in block.groupby("owner"):
            lines.append(f"  Lỗi thuộc {owner} ({PEOPLE.get(owner, '')}):")
            lines += [f"    [{r.code}] {r.detail}\n           -> {r.action}" for r in g.itertuples()]
        if "TV7" not in set(block.owner):
            lines.append("  TV7 không cần sửa code: chờ người sửa xong, chạy lại python run_all.py.")
        raise GateClosed("\n".join(lines))
    registry = pd.read_csv(READY / "feature_registry.csv", encoding="utf-8-sig")
    # config/splits.json in the repo; on Colab (only clean/ from Hugging Face) the copy inside the report
    splits_file = CONFIG / "splits.json"
    splits = json.loads(splits_file.read_text(encoding="utf-8")) if splits_file.exists() else rep["splits_config"]
    if splits != rep.get("splits_config", splits):
        raise GateClosed("config/splits.json khác ranh giới mà cổng EDA đã dùng.\n"
                         "  Người sửa: TV4 + TV7 thống nhất lại splits.json rồi chạy lại readiness.py.")
    mine = _issues_for(issues, "TV7")
    print(f"[gate] readiness {rep['verdict']} ({rep['created_at']}), features.csv {rep['inputs']['features_sha256'][:12]}… OK")
    mods = rep.get("modules", {})
    if mods:
        print("[gate] mô-đun: " + " · ".join(f"{m.get('name', k)}: {m['status']}" for k, m in mods.items()))
    for r in mine.itertuples():
        if r.severity != "INFO":
            who = "bạn sửa" if r.owner == "TV7" else f"{r.owner} sửa"
            print(f"[gate] {r.severity} {r.code} ({who}): {str(r.detail)[:150]}")
    return Gate(rep, registry, issues, splits)
