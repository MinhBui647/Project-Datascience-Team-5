"""Training / serving side of the EDA readiness gate for the whole system (TV7).

Same contract as Training ML/readiness_gate.py, plus the system modules:
    strength (1. Sức mạnh thật), style (2. Hồ sơ phong cách), schedule (3. Độ khó lịch thi đấu),
    match (4a. Nhận định trận), lineup (4b. Đội hình dự kiến), track (5. Bảng kiểm chứng).
Reads data/clean/readiness/ (written by TV4's readiness.py) and refuses to train or predict when the data is not
approved, saying WHO has to fix WHAT. A module that the gate marks NOT_READY is skipped (not trained, not served).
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
MODELS = Path(os.environ.get("EPL_SYSTEM_MODELS_DIR", HERE / "models"))
OUTPUTS = Path(os.environ.get("EPL_SYSTEM_OUTPUTS_DIR", HERE / "outputs"))
MODULES = ["strength", "style", "schedule", "match", "lineup", "track"]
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


def decisions_digest(registry_csv: Path) -> str:
    """Hash of the gate's DECISIONS only (feature, status, target_scope, condition of every model input).
    The registry file itself changes after every match day (missing rates, PSI); the decisions change rarely.
    run_all.py retrains the system when this digest (or a module status) differs from the trained one."""
    r = pd.read_csv(registry_csv)
    r = r[r.role.eq("model_input")][["feature", "status", "target_scope", "condition"]].fillna("")
    return hashlib.sha256(r.sort_values("feature").to_csv(index=False).encode("utf-8")).hexdigest()


class Gate:
    def __init__(self, report: dict, registry: pd.DataFrame, issues: pd.DataFrame, splits: dict):
        self.report, self.registry, self.issues, self.splits = report, registry, issues, splits
        use = registry[registry.role.eq("model_input")] if "role" in registry else registry.iloc[0:0]
        self.status = dict(zip(use.feature, use.status))
        self.scope = dict(zip(use.feature, use.target_scope))
        self.condition = dict(zip(use.feature, use.condition.fillna("")))
        self.source = dict(zip(registry.feature, registry.source.fillna(""))) if "source" in registry else {}
        self.modules = report.get("modules", {})

    # ---- system modules
    def module(self, name: str) -> dict:
        return self.modules.get(name, {})

    def module_status(self, name: str) -> str:
        """READY / READY_WITH_CONDITIONS / NOT_READY."""
        return self.module(name).get("status", "NOT_READY")

    def module_ready(self, name: str) -> bool:
        return self.module_status(name) in ("READY", "READY_WITH_CONDITIONS")

    def module_features(self, name: str):
        """Attributes the gate approved for a module (list, or {target: list} for 'match')."""
        return self.module(name).get("features", [])

    def why_not_ready(self, name: str) -> str:
        m = self.module(name)
        who = ", ".join(f"{p} ({PEOPLE.get(p, '')})" for p in m.get("waiting_on", [])) or "TV4 (chạy lại readiness)"
        return f"{m.get('name', name)}: {m.get('status', 'không có trong báo cáo')} - {'; '.join(m.get('reasons', []))}" \
               f"\n    Người sửa: {who}"

    # ---- match-level attributes (feature_registry.csv), same rules as Training ML
    def allowed(self, feature: str, target: str) -> bool:
        return self.status.get(feature) in ("approved", "conditional") and self.scope.get(feature) in (target, "both")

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

    def own_model(self, candidates: list[str], target: str) -> dict[str, int]:
        """Conditional inputs that need their OWN model because they only exist from some season on
        (condition 'train_from>=YYYY/YY'): {feature: first season}. Inputs that also need a fresh source or a
        minimum window are left out (they cannot be served safely by a blend)."""
        import re
        out = {}
        for c in candidates:
            cond = self.condition.get(c, "")
            m = re.search(r"train_from>=(\d{4})", cond)
            if (m and self.allowed(c, target) and self.status.get(c) == "conditional"
                    and "source_fresh" not in cond and "_n5>=" not in cond):
                out[c] = int(m.group(1))
        return out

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
    if sha256(DATA_DIR / "features.csv") != rep["inputs"]["features_sha256"]:
        raise GateClosed(
            "features.csv khác bản EDA đã duyệt (SHA256 lệch).\n"
            "  Thường gặp nhất: TV2 vừa chạy lại run_prepare.py có trận mới -> TV4 chạy lại readiness.py "
            "(python run_all.py làm cả hai).\n  Người sửa: TV4 (chạy lại cổng) / TV2 (nếu dữ liệu sai).")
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
    splits_file = CONFIG / "splits.json"
    splits = json.loads(splits_file.read_text(encoding="utf-8")) if splits_file.exists() else rep["splits_config"]
    if splits != rep.get("splits_config", splits):
        raise GateClosed("config/splits.json khác ranh giới mà cổng EDA đã dùng.\n"
                         "  Người sửa: TV4 + TV7 thống nhất lại splits.json rồi chạy lại readiness.py.")
    print(f"[gate] readiness {rep['verdict']} ({rep['created_at']}), features.csv "
          f"{rep['inputs']['features_sha256'][:12]}… OK")
    mods = rep.get("modules", {})
    if mods:
        print("[gate] mô-đun: " + " · ".join(f"{m.get('name', k)}: {m['status']}" for k, m in mods.items()))
    for r in _issues_for(issues, "TV7").itertuples():
        if r.severity != "INFO":
            who = "bạn sửa" if r.owner == "TV7" else f"{r.owner} sửa"
            print(f"[gate] {r.severity} {r.code} ({who}): {str(r.detail)[:150]}")
    return Gate(rep, registry, issues, splits)
