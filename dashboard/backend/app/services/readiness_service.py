"""Service layer for Readiness Gate endpoints (/api/v1/readiness/*)."""
from __future__ import annotations

import hashlib
import json
import logging
from pathlib import Path
import threading
from typing import Any, Callable, Literal, TypeVar

import pandas as pd

from ..core.config import CLEAN_DIR, READINESS_DIR, SYSTEM_OUTPUTS_DIR
from ..core.store import clean_float, clean_int
from ..schemas.readiness import (
    InfluenceTestItem,
    PsiDriftItem,
    ReadinessEvidenceResponse,
    ReadinessFileHashItem,
    ReadinessIssueItem,
    ReadinessIssuesResponse,
    ReadinessModuleItem,
    ReadinessSummaryResponse,
    StrengthTestItem,
    StyleAxisItem,
    StyleLoadingItem,
    TrackGateInfo,
)

logger = logging.getLogger(__name__)

_T = TypeVar("_T")
_CACHE_LOCK = threading.Lock()
_CACHE: dict[str, tuple[tuple[tuple[str, float, int], ...], Any]] = {}

_HISTORY_FILES = {"predictions_history.csv", "lineup_history.csv"}
_STYLE_STABILITY_THRESHOLD = 0.7
_TARGET_TAB_MAP: dict[str, Literal["predict", "overview", "lab"]] = {
    "match": "predict",
    "lineup": "predict",
    "strength": "overview",
    "style": "overview",
    "schedule": "overview",
    "track": "lab",
}


def _files_signature(paths: list[Path]) -> tuple[tuple[str, float, int], ...]:
    sig: list[tuple[str, float, int]] = []
    for p in paths:
        if p.exists():
            st = p.stat()
            sig.append((str(p), st.st_mtime, st.st_size))
        else:
            sig.append((str(p), 0.0, 0))
    return tuple(sig)


def _cached_by_signature(key: str, paths: list[Path], compute: Callable[[], _T]) -> _T:
    sig = _files_signature(paths)
    with _CACHE_LOCK:
        entry = _CACHE.get(key)
        if entry is not None and entry[0] == sig:
            return entry[1]
    result = compute()
    with _CACHE_LOCK:
        _CACHE[key] = (sig, result)
    return result


def _read_json_safe(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _read_csv_safe(path: Path) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame()
    return pd.read_csv(path, low_memory=False)


def _clean_str(val: Any, default: str = "") -> str:
    if val is None or (isinstance(val, float) and pd.isna(val)) or pd.isna(val):
        return default
    s = str(val).strip()
    return "" if s.lower() == "nan" else s


def _split_csv_tokens(val: Any) -> list[str]:
    s = _clean_str(val)
    if not s:
        return []
    return [tok.strip() for tok in s.split(",") if tok.strip()]


def _extract_module_features(raw_features: Any) -> list[str]:
    if isinstance(raw_features, list):
        return [str(x) for x in raw_features]
    if isinstance(raw_features, dict):
        seen: set[str] = set()
        out: list[str] = []
        for bucket in ("hda", "goals"):
            items = raw_features.get(bucket, [])
            if isinstance(items, list):
                for feat in items:
                    s = str(feat)
                    if s not in seen:
                        seen.add(s)
                        out.append(s)
        return out
    return []


def _latest_generated_at(df: pd.DataFrame) -> str | None:
    if df.empty or "generated_at" not in df.columns:
        return None
    non_null = df["generated_at"].dropna().astype(str).str.strip()
    non_null = non_null[non_null != ""]
    if non_null.empty:
        return None
    parsed = pd.to_datetime(non_null, errors="coerce")
    if parsed.notna().any():
        idx = parsed.idxmax()
        return str(non_null.loc[idx])
    return str(non_null.max())


def _inspect_output_file_hashes(expected_sha: str | None) -> list[ReadinessFileHashItem]:
    if not SYSTEM_OUTPUTS_DIR.exists():
        return []
    csv_paths = sorted(SYSTEM_OUTPUTS_DIR.glob("*.csv"))
    items: list[ReadinessFileHashItem] = []
    for path in csv_paths:
        is_history = path.name in _HISTORY_FILES
        try:
            df = pd.read_csv(path, low_memory=False)
        except Exception as exc:
            logger.warning("Failed reading %s for hash check: %s", path, exc)
            items.append(
                ReadinessFileHashItem(
                    file=path.name,
                    rows=0,
                    sha256=None,
                    latest_generated_at=None,
                    matches_report=False,
                    is_history=is_history,
                )
            )
            continue

        rows = int(len(df))
        latest_gen = _latest_generated_at(df)
        sha256: str | None = None
        matches_report = False

        if "features_sha256" in df.columns and not df.empty:
            target_df = df
            if is_history and latest_gen is not None and "generated_at" in df.columns:
                target_df = df[df["generated_at"].astype(str).str.strip() == latest_gen]

            vals = [
                str(v).strip()
                for v in target_df["features_sha256"].dropna().tolist()
                if str(v).strip() and str(v).strip().lower() != "nan"
            ]
            unique_vals = list(dict.fromkeys(vals))
            if unique_vals:
                sha256 = unique_vals[-1] if is_history else unique_vals[0]
                matches_report = bool(
                    expected_sha and len(unique_vals) == 1 and unique_vals[0] == expected_sha
                )

        items.append(
            ReadinessFileHashItem(
                file=path.name,
                rows=rows,
                sha256=sha256,
                latest_generated_at=latest_gen,
                matches_report=matches_report,
                is_history=is_history,
            )
        )
    return items


def _load_all_issues(report: dict[str, Any]) -> list[ReadinessIssueItem]:
    issues_df = _read_csv_safe(READINESS_DIR / "issues.csv")
    items: list[ReadinessIssueItem] = []
    if not issues_df.empty:
        for row in issues_df.to_dict(orient="records"):
            items.append(
                ReadinessIssueItem(
                    code=_clean_str(row.get("code")),
                    severity=_clean_str(row.get("severity")),
                    owner=_clean_str(row.get("owner")),
                    notify=_split_csv_tokens(row.get("notify")),
                    title=_clean_str(row.get("title")),
                    modules=_split_csv_tokens(row.get("modules")),
                    detail=_clean_str(row.get("detail")),
                    evidence=_clean_str(row.get("evidence")),
                    action=_clean_str(row.get("action")),
                    done_when=_clean_str(row.get("done_when")),
                )
            )
        return items

    for row in report.get("issues", []):
        items.append(
            ReadinessIssueItem(
                code=_clean_str(row.get("code")),
                severity=_clean_str(row.get("severity")),
                owner=_clean_str(row.get("owner")),
                notify=_split_csv_tokens(row.get("notify")),
                title=_clean_str(row.get("title")),
                modules=_split_csv_tokens(row.get("modules")),
                detail=_clean_str(row.get("detail")),
                evidence=_clean_str(row.get("evidence")),
                action=_clean_str(row.get("action")),
                done_when=_clean_str(row.get("done_when")),
            )
        )
    return items


def get_readiness_summary() -> ReadinessSummaryResponse:
    report_path = READINESS_DIR / "readiness_report.json"
    if not report_path.exists():
        return ReadinessSummaryResponse(
            available=False,
            verdict="UNAVAILABLE",
            note="Không tìm thấy thư mục hoặc tệp Readiness/reports/readiness_report.json.",
        )

    output_csvs = sorted(SYSTEM_OUTPUTS_DIR.glob("*.csv")) if SYSTEM_OUTPUTS_DIR.exists() else []
    features_path = CLEAN_DIR / "features.csv"
    watched = [report_path, READINESS_DIR / "issues.csv", features_path, *output_csvs]

    def _file_sha256(path: Path) -> str | None:
        if not path.exists():
            return None
        h = hashlib.sha256()
        with open(path, "rb") as fh:
            for chunk in iter(lambda: fh.read(1 << 16), b""):
                h.update(chunk)
        return h.hexdigest()

    def _compute() -> ReadinessSummaryResponse:
        report = _read_json_safe(report_path)
        if not report:
            return ReadinessSummaryResponse(available=False, verdict="UNAVAILABLE")

        inputs = report.get("inputs", {})
        expected_sha = _clean_str(inputs.get("features_sha256")) or None
        live_features_sha = _file_sha256(features_path)
        report_matches_live = live_features_sha is None or expected_sha == live_features_sha
        file_hashes = _inspect_output_file_hashes(expected_sha)
        checked_count = len(file_hashes)
        matched_count = sum(1 for item in file_hashes if item.matches_report)
        hash_consistent = (
            checked_count > 0
            and matched_count == checked_count
            and report_matches_live
        )

        modules: list[ReadinessModuleItem] = []
        counts_by_status: dict[str, int] = {}
        for key, raw_mod in report.get("modules", {}).items():
            status = _clean_str(raw_mod.get("status"), "UNKNOWN")
            counts_by_status[status] = counts_by_status.get(status, 0) + 1
            modules.append(
                ReadinessModuleItem(
                    key=str(key),
                    name=_clean_str(raw_mod.get("name"), str(key)),
                    question=_clean_str(raw_mod.get("question")),
                    status=status,
                    reasons=[str(r) for r in raw_mod.get("reasons", [])],
                    features=_extract_module_features(raw_mod.get("features")),
                    recommended=[str(r) for r in raw_mod.get("recommended", [])],
                    waiting_on=[str(w) for w in raw_mod.get("waiting_on", [])],
                    issue_codes=[str(c) for c in raw_mod.get("issue_codes", [])],
                    target_tab=_TARGET_TAB_MAP.get(str(key), "overview"),
                )
            )

        issues = _load_all_issues(report)
        counts_by_severity: dict[str, int] = {}
        counts_by_owner: dict[str, int] = {}
        for issue in issues:
            if issue.severity:
                counts_by_severity[issue.severity] = counts_by_severity.get(issue.severity, 0) + 1
            if issue.owner:
                counts_by_owner[issue.owner] = counts_by_owner.get(issue.owner, 0) + 1

        splits = {str(k): str(v) for k, v in report.get("splits", {}).items()}
        note = _clean_str(report.get("splits_config", {}).get("note")) or None
        if not report_matches_live:
            stale_msg = "Báo cáo Readiness và các file đầu ra 6 mô-đun đang dùng phiên bản features.csv cũ hơn dữ liệu hiện tại."
            note = f"{note} · {stale_msg}" if note else stale_msg

        return ReadinessSummaryResponse(
            available=True,
            verdict=_clean_str(report.get("verdict"), "UNKNOWN"),
            created_at=_clean_str(report.get("created_at")) or None,
            hf_revision=_clean_str(inputs.get("hf_revision")) or None,
            data_schema_version=clean_int(inputs.get("data_schema_version")),
            n_matches=clean_int(inputs.get("n_matches")) or 0,
            latest_played_match=_clean_str(inputs.get("latest_played_match")) or None,
            features_sha256=expected_sha,
            hash_consistent=hash_consistent,
            checked_files_count=checked_count,
            matched_files_count=matched_count,
            file_hashes=file_hashes,
            splits=splits,
            modules=modules,
            counts_by_status=counts_by_status,
            counts_by_severity=counts_by_severity,
            counts_by_owner=counts_by_owner,
            note=note,
        )

    return _cached_by_signature("readiness_summary", watched, _compute)


def get_readiness_issues(
    severity: str | None = None,
    owner: str | None = None,
    module: str | None = None,
) -> ReadinessIssuesResponse:
    report_path = READINESS_DIR / "readiness_report.json"
    issues_path = READINESS_DIR / "issues.csv"
    if not report_path.exists() and not issues_path.exists():
        return ReadinessIssuesResponse(available=False)

    def _load_base() -> tuple[list[ReadinessIssueItem], list[str], list[str], list[str]]:
        report = _read_json_safe(report_path)
        all_items = _load_all_issues(report)
        owners = sorted({it.owner for it in all_items if it.owner})
        severities = sorted({it.severity for it in all_items if it.severity})
        modules = sorted({m for it in all_items for m in it.modules if m})
        return all_items, owners, severities, modules

    all_items, owners, severities, modules = _cached_by_signature(
        "readiness_issues_all", [report_path, issues_path], _load_base
    )

    sev_filter = severity.strip().upper() if severity and severity.strip() else None
    owner_filter = owner.strip().upper() if owner and owner.strip() else None
    mod_filter = module.strip().lower() if module and module.strip() else None

    filtered = [
        it
        for it in all_items
        if (sev_filter is None or it.severity.upper() == sev_filter)
        and (owner_filter is None or it.owner.upper() == owner_filter)
        and (mod_filter is None or any(m.lower() == mod_filter for m in it.modules))
    ]

    return ReadinessIssuesResponse(
        available=True,
        total=len(filtered),
        owners=owners,
        severities=severities,
        modules=modules,
        items=filtered,
    )


def get_readiness_evidence() -> ReadinessEvidenceResponse:
    report_path = READINESS_DIR / "readiness_report.json"
    if not report_path.exists():
        return ReadinessEvidenceResponse(available=False)

    inf_path = READINESS_DIR / "influence_tests.csv"
    str_path = READINESS_DIR / "strength_tests.csv"
    reg_path = READINESS_DIR / "feature_registry.csv"
    watched = [report_path, inf_path, str_path, reg_path]

    def _compute() -> ReadinessEvidenceResponse:
        report = _read_json_safe(report_path)
        if not report:
            return ReadinessEvidenceResponse(available=False)

        inf_df = _read_csv_safe(inf_path)
        influence_tests: list[InfluenceTestItem] = []
        if not inf_df.empty:
            for row in inf_df.to_dict(orient="records"):
                influence_tests.append(
                    InfluenceTestItem(
                        test_id=_clean_str(row.get("test_id")),
                        name=_clean_str(row.get("name")),
                        features=_clean_str(row.get("features")),
                        n_matches=clean_int(row.get("n_matches")) or 0,
                        eval_seasons=_clean_str(row.get("eval_seasons")),
                        delta_hda=clean_float(row.get("delta_hda")),
                        ci_low_hda=clean_float(row.get("ci_low_hda")),
                        ci_high_hda=clean_float(row.get("ci_high_hda")),
                        p_holm_hda=clean_float(row.get("p_holm_hda")),
                        outcome_hda=_clean_str(row.get("outcome_hda")),
                        delta_goals=clean_float(row.get("delta_goals")),
                        ci_low_goals=clean_float(row.get("ci_low_goals")),
                        ci_high_goals=clean_float(row.get("ci_high_goals")),
                        p_holm_goals=clean_float(row.get("p_holm_goals")),
                        outcome_goals=_clean_str(row.get("outcome_goals")),
                    )
                )

        str_df = _read_csv_safe(str_path)
        strength_tests: list[StrengthTestItem] = []
        if not str_df.empty:
            for row in str_df.to_dict(orient="records"):
                strength_tests.append(
                    StrengthTestItem(
                        test_id=_clean_str(row.get("test_id")),
                        name=_clean_str(row.get("name")),
                        features=_clean_str(row.get("features")),
                        n_rows=clean_int(row.get("n_rows")) or 0,
                        eval_seasons=_clean_str(row.get("eval_seasons")),
                        r2_base=clean_float(row.get("r2_base")),
                        r2_new=clean_float(row.get("r2_new")),
                        delta_mse=clean_float(row.get("delta_mse")),
                        ci_low=clean_float(row.get("ci_low")),
                        ci_high=clean_float(row.get("ci_high")),
                        outcome=_clean_str(row.get("outcome")),
                    )
                )

        style_raw = report.get("style_axes", {})
        stabilities = style_raw.get("stability_by_axis", [])
        style_axes: list[StyleAxisItem] = []
        for ax in style_raw.get("axes", []):
            axis_num = clean_int(ax.get("axis")) or 0
            idx = axis_num - 1
            stab = clean_float(stabilities[idx]) if 0 <= idx < len(stabilities) else None
            usable = bool(stab is not None and stab >= _STYLE_STABILITY_THRESHOLD)
            top_loadings = [
                StyleLoadingItem(
                    feature=str(pair[0]),
                    weight=clean_float(pair[1]) or 0.0,
                )
                for pair in ax.get("top", [])
                if isinstance(pair, (list, tuple)) and len(pair) >= 2
            ]
            style_axes.append(
                StyleAxisItem(
                    axis=axis_num,
                    explained=clean_float(ax.get("explained")) or 0.0,
                    stability=stab,
                    usable=usable,
                    top_loadings=top_loadings,
                )
            )

        reg_df = _read_csv_safe(reg_path)
        feature_status_counts: dict[str, int] = {}
        psi_drift: list[PsiDriftItem] = []
        if not reg_df.empty:
            if "status" in reg_df.columns:
                for st, cnt in reg_df["status"].dropna().astype(str).value_counts().items():
                    feature_status_counts[str(st)] = int(cnt)

            psi_col = pd.to_numeric(reg_df.get("psi_train_current", pd.Series(index=reg_df.index, dtype=float)), errors="coerce")
            psi_col = psi_col.where(psi_col.map(lambda value: clean_float(value) is not None))
            drifted = reg_df[psi_col.notna() & (psi_col >= 0.05)].copy()
            drifted["_psi_sort"] = psi_col.loc[drifted.index]
            drifted = drifted.sort_values("_psi_sort", ascending=False).head(15)
            for row in drifted.to_dict(orient="records"):
                psi_drift.append(
                    PsiDriftItem(
                        feature=_clean_str(row.get("feature")),
                        group=_clean_str(row.get("group")),
                        status=_clean_str(row.get("status")),
                        psi_train_dev=clean_float(row.get("psi_train_dev")),
                        psi_train_current=clean_float(row.get("psi_train_current")),
                        condition=_clean_str(row.get("condition")),
                    )
                )

        track_ev = report.get("modules", {}).get("track", {}).get("evidence", {})
        predictions_cnt = clean_int(track_ev.get("predictions")) or 0
        resolved_cnt = clean_int(track_ev.get("resolved")) or 0
        min_resolved = clean_int(track_ev.get("min_resolved")) or 30
        track_gate = TrackGateInfo(
            predictions=predictions_cnt,
            resolved=resolved_cnt,
            min_resolved=min_resolved,
            publish=resolved_cnt >= min_resolved,
        )

        return ReadinessEvidenceResponse(
            available=True,
            influence_tests=influence_tests,
            strength_tests=strength_tests,
            style_axes=style_axes,
            style_threshold=_STYLE_STABILITY_THRESHOLD,
            psi_drift=psi_drift,
            track_gate=track_gate,
            feature_status_counts=feature_status_counts,
        )

    return _cached_by_signature("readiness_evidence", watched, _compute)
