"""Unified ``Crawl`` entrypoint: one dispatcher, one implementation per source.

Profiles select which sources run; scopes select the run shape. Browser/local
sources are resolved lazily from the fixed internal ``private_crawlers``
subtree inside ``crawlers/`` and are never imported by the core
dispatcher. Multiple workers shard
their checkpoint state and capture files by ``worker_id``; ``finalize_capture``
then merges them into a single per-source capture.

Usage:
    python -m crawlers.run --profile ci --scope daily --mode plan
    python -m crawlers.run --profile ci --scope daily --mode execute [--sync]
    python -m crawlers.run --profile ci --scope history --mode execute
    python -m crawlers.run --profile local --scope daily --mode plan
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from crawlers.contracts.compat import (
    MissingLocalPackageError,
    build_run_receipt,
    load_local_provider,
)
from crawlers.contracts.governance import compute_coverage_mode
from crawlers.contracts.manifests import CaptureArtifact, CaptureManifest
from crawlers.contracts.registry import SOURCE_REGISTRY, active_sources_for_profile, sources_for_scope
from crawlers.hf_gateway import (
    DEFAULT_HF_REPO_ID,
    sync_bronze_to_hf,
    sync_hf_to_bronze,
    upload_capture,
    verify_artifacts,
    with_hf_commit,
)
from crawlers.sources import source_factories
from crawlers.sources.base import log_progress, utc_now
from crawlers.paths import get_paths

DEFAULT_SEASON_LABEL = "2026_2027"
VALID_SCOPES = ("daily", "backfill")
VALID_TASKS = ("daily_public", "daily_private", "daily_all")
_RUN_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


def _validate_run_id(run_id: str) -> str:
    value = str(run_id).strip()
    if not value or ".." in value or "/" in value or "\\" in value or not _RUN_ID_RE.fullmatch(value):
        raise ValueError(
            f"Invalid run_id {run_id!r}: must match {_RUN_ID_RE.pattern} and contain no path separators or '..'"
        )
    return value


def expand_tasks(tasks: tuple[str, ...] | list[str]) -> list[str]:
    """Expand daily task aliases (``daily_all``) into deduplicated ordered tasks."""
    expanded: list[str] = []
    for task in tasks:
        items = ("daily_public", "daily_private") if task == "daily_all" else (task,)
        for item in items:
            if item not in ("daily_public", "daily_private"):
                raise ValueError(f"Unknown task: {item!r}")
            if item not in expanded:
                expanded.append(item)
    return expanded


def _task_spec(task: str) -> tuple[str, str, tuple[str, ...] | None]:
    """Map daily task preset to ``(profile, scope, sources)``."""
    if task == "daily_public":
        return "ci", "daily", None
    if task == "daily_private":
        local_sources = tuple(s.source_id for s in sources_for_scope("local") if s.crawl_active)
        return "local", "daily", local_sources
    raise ValueError(f"Unknown task: {task!r}")


def _default_scope(profile: str) -> str:
    return "daily"


def _scope_bucket(scope: str) -> str:
    return "26_27"


def load_adapters(
    profile: str,
    *,
    sources: tuple[str, ...] | None = None,
    repo_root: Path | None = None,
):
    """Resolve adapters for ``profile``; CI sources eagerly, local ones lazily."""
    selected = tuple(sources) if sources else active_sources_for_profile(profile)
    factories = source_factories()
    adapters: dict[str, Any] = {}
    local_provider = None
    for source_id in selected:
        factory = factories.get(source_id)
        if factory is not None:
            adapters[source_id] = factory()
            continue
        if local_provider is None:
            local_provider = load_local_provider(kinds=("crawlers",), repo_root=repo_root)
        local_factory = local_provider.crawler_factories.get(source_id)
        if local_factory is None:
            raise MissingLocalPackageError(
                f"local provider for profile {profile!r} does not implement source {source_id!r}"
            )
        adapters[source_id] = local_factory()
    return selected, adapters, local_provider


def _scope_adapters(adapters: dict[str, Any], scope: str) -> dict[str, Any]:
    """Keep only adapters that declare support for ``scope`` (run shape)."""
    return {sid: a for sid, a in adapters.items() if scope in getattr(a, "supported_modes", ())}


def _sources_summary(selected: tuple[str, ...]) -> list[dict[str, Any]]:
    return [
        {
            "source_id": source_id,
            "scope": SOURCE_REGISTRY[source_id].scope,
            "requires_browser": SOURCE_REGISTRY[source_id].requires_browser,
        }
        for source_id in selected
    ]


def plan_profile(
    profile: str,
    *,
    run_id: str | None = None,
    write_receipt: bool = False,
    sources: tuple[str, ...] | None = None,
    scope: str | None = None,
    season_label: str = DEFAULT_SEASON_LABEL,
) -> dict:
    """Build a zero-network crawl execution plan and RunReceipt for ``profile``."""
    paths = get_paths()
    scope = scope or _default_scope(profile)
    _, adapters, local_provider = load_adapters(profile, sources=sources, repo_root=paths.root)
    adapters = _scope_adapters(adapters, scope)
    selected = tuple(adapters)
    coverage_mode, missing_required = compute_coverage_mode(selected, buckets=(_scope_bucket(scope),))
    rid = _validate_run_id(run_id) if run_id is not None else f"crawl_{profile}_{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}"
    receipt = build_run_receipt(
        run_id=rid,
        profile=profile,
        coverage_mode=coverage_mode,
        core_repo_root=paths.root,
        local_provider=local_provider,
        notes=f"crawl plan scope={scope} missing_required={list(missing_required)}",
    )
    plans: dict[str, Any] = {}
    for source_id, adapter in adapters.items():
        plans[source_id] = adapter.plan(mode=scope, paths=paths, season_label=season_label)
    if write_receipt:
        receipt.write_json(paths.run_dir(rid) / "run_receipt.json")
    return {
        "run_id": rid,
        "profile": profile,
        "mode": "plan",
        "scope": scope,
        "sources": _sources_summary(selected),
        "plans": plans,
        "receipt": receipt.to_dict(),
    }


def finalize_capture(source_id: str, *, run_dir: str | Path, worker_count: int) -> dict:
    """Merge per-worker capture manifests for ``source_id`` into one final capture."""
    captures_dir = Path(run_dir) / "captures"
    parts: list[CaptureManifest] = []
    for worker in range(worker_count):
        part = captures_dir / f"{source_id}.worker{worker}.json"
        if part.is_file():
            parts.append(CaptureManifest.from_dict(json.loads(part.read_text(encoding="utf-8"))))
    if not parts:
        raise FileNotFoundError(f"no worker captures for {source_id!r} under {captures_dir}")

    merged: dict[tuple[str, str], CaptureArtifact] = {}
    for manifest in parts:
        for artifact in manifest.artifacts:
            merged[(artifact.relative_path, artifact.artifact_kind)] = artifact
    completed = all(manifest.completed for manifest in parts)
    up_to_date = all(manifest.up_to_date for manifest in parts) and not merged
    blocked = None if completed else "; ".join(
        sorted({m.blocked_reason for m in parts if m.blocked_reason})
    )
    final = CaptureManifest(
        capture_id=f"{source_id}_final",
        source=source_id,
        scope=parts[0].scope,
        mode=parts[0].mode,
        hf_repo_id=parts[0].hf_repo_id,
        hf_commit_sha=parts[0].hf_commit_sha,
        completed=completed,
        artifacts=tuple(merged.values()),
        created_at_utc=utc_now(),
        blocked_reason=blocked,
        up_to_date=up_to_date,
    )
    (captures_dir / f"{source_id}.json").write_text(
        json.dumps(final.to_dict(), ensure_ascii=False, indent=2), encoding="utf-8",
    )
    return final.to_dict()


def execute_profile(
    profile: str,
    *,
    run_id: str | None = None,
    scope: str | None = None,
    sync_hf: bool = False,
    sources: tuple[str, ...] | None = None,
    season_label: str = DEFAULT_SEASON_LABEL,
    write_receipt: bool = True,
    worker_id: int | None = None,
    worker_count: int = 1,
    finalize: bool = False,
    quiet: bool = False,
    hf_puller: Any = None,
    hf_pusher: Any = None,
) -> dict:
    """Execute the 3-step crawl flow: pull newer HF -> crawl to bronze -> push bronze delta."""
    paths = get_paths()
    scope = scope or _default_scope(profile)
    _, adapters, local_provider = load_adapters(profile, sources=sources, repo_root=paths.root)
    adapters = _scope_adapters(adapters, scope)
    selected = tuple(adapters)
    coverage_mode, missing_required = compute_coverage_mode(selected, buckets=(_scope_bucket(scope),))
    rid = _validate_run_id(run_id) if run_id is not None else f"crawl_{profile}_{scope}_{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}"
    run_dir = paths.run_dir(rid)
    captures_dir = run_dir / "captures"
    captures_dir.mkdir(parents=True, exist_ok=True)
    suffix = f".worker{worker_id}" if worker_id is not None else ""

    exec_paths = paths

    if not quiet:
        print("=" * 72, flush=True)
        print(f"[RUN] id={rid} | profile={profile} | scope={scope} | sync_hf={sync_hf}", flush=True)
        print(f"[RUN] sources={list(selected)} | season={season_label}", flush=True)
        if sync_hf:
            print(f"[BRONZE] Luu truc tiep tai: {exec_paths.hf_bronze_dir} va dong bo 2 chieu voi HF", flush=True)
        else:
            print(f"[LOCAL] Luu file tai: {exec_paths.hf_bronze_dir}", flush=True)
        print("=" * 72, flush=True)

    hf_pull_result: dict[str, Any] | None = None
    hf_push_result: dict[str, Any] | None = None
    hf_sync_error: str | None = None
    if sync_hf and worker_id is None:
        pull_fn = hf_puller or sync_hf_to_bronze
        try:
            hf_pull_result = pull_fn(exec_paths.hf_bronze_dir, sources=selected, season_label=season_label)
        except Exception as exc:  # noqa: BLE001
            hf_sync_error = f"HF -> Bronze FAIL: {type(exc).__name__}: {exc}"
            if not quiet:
                log_progress("sync", "HF -> Bronze FAIL", hf_sync_error)

    captures: dict[str, Any] = {}
    total_sources = len(adapters)
    for idx, (source_id, adapter) in enumerate(adapters.items(), 1):
        if not quiet:
            print(f"\n--- [{idx}/{total_sources}] Source: {source_id} (mode={scope}) ---", flush=True)
        unexpected_exc = False
        try:
            manifest = adapter.execute(
                mode=scope, paths=exec_paths, season_label=season_label, sync_hf=sync_hf,
                worker_id=worker_id,
            )
            if not isinstance(manifest, CaptureManifest):
                raise TypeError(f"{source_id} adapter returned {type(manifest).__name__}, expected CaptureManifest")
            manifest.validate()
        except Exception as exc:  # noqa: BLE001
            unexpected_exc = True
            log_progress(source_id, "ERROR", f"{type(exc).__name__}: {exc}")
            manifest = CaptureManifest(
                capture_id=f"{source_id}_{scope}",
                source=source_id,
                scope=SOURCE_REGISTRY[source_id].scope if source_id in SOURCE_REGISTRY else "local",
                mode=scope,
                hf_repo_id=DEFAULT_HF_REPO_ID,
                hf_commit_sha=None,
                completed=False,
                artifacts=(),
                created_at_utc=utc_now(),
                blocked_reason=f"{type(exc).__name__}: {exc}",
            )

        uploaded: bool | None = None
        upload_error: str | None = None
        if manifest.up_to_date and not manifest.artifacts:
            if not quiet:
                log_progress(source_id, "Status", "Da dong bo voi HF (0 file thieu). Khong can upload.")
        elif sync_hf and manifest.artifacts:
            if not quiet:
                log_progress(source_id, "Verify", f"Dang kiem tra SHA256 cho {len(manifest.artifacts)} file...")
            ok, problems = verify_artifacts(manifest.artifacts, exec_paths.data_dir)
            if not ok:
                uploaded, upload_error = False, f"verify failed: {problems[:3]}"
                if not quiet:
                    log_progress(source_id, "Verify FAIL", upload_error)
            else:
                try:
                    manifest = with_hf_commit(manifest, upload_capture(manifest, exec_paths.data_dir))
                    uploaded = True
                except Exception as exc:  # noqa: BLE001 - upload failure must not fake a revision
                    uploaded, upload_error = False, f"{type(exc).__name__}: {exc}"
                    if not quiet:
                        log_progress(source_id, "HF Upload FAIL", upload_error)
        elif not sync_hf and manifest.artifacts:
            if not quiet:
                log_progress(source_id, "Saved", f"Da luu {len(manifest.artifacts)} file local (bo qua upload HF).")
        if not manifest.completed and not quiet:
            log_progress(source_id, "Blocked", str(manifest.blocked_reason or "unknown error"))

        (captures_dir / f"{source_id}{suffix}.json").write_text(
            json.dumps(manifest.to_dict(), ensure_ascii=False, indent=2), encoding="utf-8",
        )
        captures[source_id] = {
            "completed": manifest.completed,
            "up_to_date": manifest.up_to_date,
            "artifacts": len(manifest.artifacts),
            "blocked_reason": manifest.blocked_reason,
            "hf_commit_sha": manifest.hf_commit_sha,
            "uploaded": uploaded,
            "upload_error": upload_error,
            "unexpected_error": unexpected_exc,
        }

    if finalize and worker_id is None and worker_count > 1:
        for source_id in adapters:
            merged = finalize_capture(source_id, run_dir=run_dir, worker_count=worker_count)
            captures[source_id] = {
                **captures[source_id],
                "finalized": True,
                "completed": merged["completed"],
                "artifacts": len(merged["artifacts"]),
                "blocked_reason": merged.get("blocked_reason"),
            }

    if sync_hf and worker_id is None:
        push_fn = hf_pusher or sync_bronze_to_hf
        try:
            hf_push_result = push_fn(exec_paths.hf_bronze_dir, sources=selected, season_label=season_label)
        except Exception as exc:  # noqa: BLE001
            push_err = f"Bronze -> HF FAIL: {type(exc).__name__}: {exc}"
            hf_sync_error = f"{hf_sync_error}; {push_err}" if hf_sync_error else push_err
            if not quiet:
                log_progress("sync", "Bronze -> HF FAIL", push_err)

    receipt = build_run_receipt(
        run_id=rid,
        profile=profile,
        coverage_mode=coverage_mode,
        core_repo_root=paths.root,
        local_provider=local_provider,
        notes=f"crawl execute scope={scope} missing_required={list(missing_required)}",
    )
    if write_receipt:
        receipt.write_json(run_dir / "run_receipt.json")
    result = {
        "run_id": rid,
        "profile": profile,
        "mode": "execute",
        "scope": scope,
        "sources": _sources_summary(selected),
        "captures": captures,
        "hf_sync": {
            "pull": hf_pull_result,
            "push": hf_push_result,
            "error": hf_sync_error,
        },
        "staging_dir": None,
        "temp_cleaned": False,
        "temp_files_deleted": 0,
        "temp_bytes_deleted": 0,
        "receipt": receipt.to_dict(),
    }
    if write_receipt:
        (run_dir / "run_summary.json").write_text(
            json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8",
        )
    if not quiet:
        print("\n" + "=" * 72, flush=True)
        print(f"[SUMMARY] run_id={rid}", flush=True)
        for sid, info in captures.items():
            state = (
                "UP_TO_DATE" if info.get("up_to_date") and info["artifacts"] == 0
                else "UPLOADED" if info["uploaded"] is True
                else "SAVED_LOCAL" if (info["completed"] and info["uploaded"] is None)
                else "UPLOAD_FAILED" if info["uploaded"] is False
                else "FAILED"
            )
            extra = info["hf_commit_sha"][:8] if info["hf_commit_sha"] else (info["upload_error"] or info["blocked_reason"] or "")
            print(f"  - {sid:15s} | {state:13s} | artifacts={info['artifacts']:3d} | {extra}", flush=True)
        print("=" * 72, flush=True)
    return result


def _is_result_ok(result: dict[str, Any], sync_hf: bool) -> bool:
    ok = all(c["completed"] for c in result["captures"].values())
    if sync_hf:
        ok = ok and all(c["uploaded"] is not False for c in result["captures"].values())
        ok = ok and not (result.get("hf_sync") or {}).get("error")
    return ok


def _filter_task_sources(task_sources: tuple[str, ...] | None, requested: tuple[str, ...] | None, profile: str) -> tuple[str, ...] | None:
    if not requested:
        return task_sources
    pool = task_sources if task_sources is not None else active_sources_for_profile(profile)
    filtered = tuple(s for s in pool if s in requested)
    return filtered


def sync_profile(
    profile: str,
    *,
    sources: tuple[str, ...] | None = None,
    season_label: str = DEFAULT_SEASON_LABEL,
    direction: str = "both",
    quiet: bool = False,
    hf_puller: Any = None,
    hf_pusher: Any = None,
) -> dict[str, Any]:
    """Synchronize local ``bronze/huggingface`` with HF without crawling external sites."""
    paths = get_paths()
    selected = tuple(sources) if sources else active_sources_for_profile(profile)
    pull_res: dict[str, Any] | None = None
    push_res: dict[str, Any] | None = None
    err: str | None = None
    if not quiet:
        print("=" * 72, flush=True)
        print(f"[SYNC] profile={profile} | direction={direction} | sources={list(selected)}", flush=True)
        print(f"[BRONZE] Thu muc dong bo: {paths.hf_bronze_dir}", flush=True)
        print("=" * 72, flush=True)
    if direction in ("both", "pull"):
        pull_fn = hf_puller or sync_hf_to_bronze
        try:
            pull_res = pull_fn(paths.hf_bronze_dir, sources=selected, season_label=season_label)
        except Exception as exc:  # noqa: BLE001
            err = f"HF -> Bronze FAIL: {type(exc).__name__}: {exc}"
            if not quiet:
                log_progress("sync", "HF -> Bronze FAIL", err)
    if direction in ("both", "push"):
        push_fn = hf_pusher or sync_bronze_to_hf
        try:
            push_res = push_fn(paths.hf_bronze_dir, sources=selected, season_label=season_label)
        except Exception as exc:  # noqa: BLE001
            push_err = f"Bronze -> HF FAIL: {type(exc).__name__}: {exc}"
            err = f"{err}; {push_err}" if err else push_err
            if not quiet:
                log_progress("sync", "Bronze -> HF FAIL", push_err)
    return {
        "profile": profile,
        "mode": "sync",
        "direction": direction,
        "sources": list(selected),
        "hf_sync": {"pull": pull_res, "push": push_res, "error": err},
    }


def _dispatch_profile(args) -> int:
    sync_hf = bool(args.sync) and not bool(args.no_sync)
    requested_sources = tuple(args.source) if args.source else None
    if args.mode == "sync":
        if args.task:
            merged: list[str] = []
            for task in expand_tasks(args.task):
                profile, _, t_sources = _task_spec(task)
                for sid in (_filter_task_sources(t_sources, requested_sources, profile) or active_sources_for_profile(profile)):
                    if sid not in merged and (not requested_sources or sid in requested_sources):
                        merged.append(sid)
            sources = tuple(merged)
            prof = "local" if any(s in ("fotmob", "whoscored") for s in sources) else "ci"
        else:
            prof = args.profile
            pool = active_sources_for_profile(prof)
            sources = tuple(s for s in pool if not requested_sources or s in requested_sources)
        res = sync_profile(
            prof,
            sources=sources,
            season_label=args.season_label,
            direction=args.sync_direction,
            quiet=bool(args.json),
        )
        if args.json:
            print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0 if not (res.get("hf_sync") or {}).get("error") else 1
    if args.task:
        tasks = expand_tasks(args.task)
        if args.mode == "plan":
            plans = []
            for task in tasks:
                profile, scope, sources = _task_spec(task)
                sources = _filter_task_sources(sources, requested_sources, profile)
                if sources == ():
                    continue
                rid = f"{args.run_id}_{task}" if args.run_id else None
                plans.append({
                    "task": task,
                    **plan_profile(
                        profile, run_id=rid, write_receipt=args.write_receipt,
                        sources=sources, scope=scope, season_label=args.season_label,
                    ),
                })
            print(json.dumps({"mode": "plan", "tasks": plans}, ensure_ascii=False, indent=2))
            return 0
        results = []
        for idx, task in enumerate(tasks, 1):
            profile, scope, sources = _task_spec(task)
            sources = _filter_task_sources(sources, requested_sources, profile)
            if sources == ():
                continue
            if not args.json:
                print(f"\n>>> [TASK {idx}/{len(tasks)}] {task} (profile={profile}, scope={scope}) <<<", flush=True)
            rid = f"{args.run_id}_{task}" if args.run_id else None
            res = execute_profile(
                profile, run_id=rid, scope=scope, sync_hf=sync_hf,
                sources=sources, season_label=args.season_label,
                worker_id=args.worker_id, worker_count=args.worker_count,
                finalize=args.finalize, quiet=bool(args.json),
            )
            results.append({"task": task, **res})
        if args.json:
            print(json.dumps({"mode": "execute", "tasks": results}, ensure_ascii=False, indent=2))
        if not results and requested_sources:
            print(f"[!] Khong co source nao thuoc {list(requested_sources)} trong task da chon.", file=sys.stderr)
            return 2
        return 0 if all(_is_result_ok(r, sync_hf) for r in results) else 1

    scope = args.scope or _default_scope(args.profile)
    sources = tuple(args.source) if args.source else None
    if args.mode == "plan":
        plan = plan_profile(
            args.profile, run_id=args.run_id, write_receipt=args.write_receipt,
            sources=sources, scope=scope, season_label=args.season_label,
        )
        print(json.dumps(plan, ensure_ascii=False, indent=2))
        return 0
    result = execute_profile(
        args.profile, run_id=args.run_id, scope=scope, sync_hf=sync_hf,
        sources=sources, season_label=args.season_label,
        worker_id=args.worker_id, worker_count=args.worker_count,
        finalize=args.finalize, quiet=bool(args.json),
    )
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if _is_result_ok(result, sync_hf) else 1


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    if hasattr(sys.stderr, "reconfigure"):
        try:
            sys.stderr.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    argv = list(sys.argv[1:] if argv is None else argv)
    if not argv:
        print(__doc__)
        return 2
    if argv[0] == "crawl":
        argv = argv[1:]

    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--profile", choices=("ci", "local"), default=None)
    ap.add_argument("--task", action="append", choices=VALID_TASKS, default=None,
                    help="high-level daily task preset (daily_public, daily_private, daily_all); repeatable")
    ap.add_argument("--mode", choices=("plan", "execute", "sync"), default="plan")
    ap.add_argument("--sync-direction", choices=("both", "pull", "push"), default="both",
                    help="HF sync direction when --mode sync is active")
    ap.add_argument("--scope", choices=VALID_SCOPES, default=None)
    ap.add_argument("--source", action="append", default=None,
                    help="restrict to specific source id(s); repeatable")
    ap.add_argument("--run-id", default=None)
    ap.add_argument("--season-label", default=DEFAULT_SEASON_LABEL)
    ap.add_argument("--worker-id", type=int, default=None, help="shard index for parallel workers")
    ap.add_argument("--worker-count", type=int, default=1, help="number of parallel workers")
    ap.add_argument("--finalize", action="store_true", help="merge worker captures into one per source")
    ap.add_argument("--sync", action="store_true", help="upload verified captures to Hugging Face")
    ap.add_argument("--no-sync", action="store_true")
    ap.add_argument("--write-receipt", action="store_true")
    ap.add_argument("--json", action="store_true", help="print JSON output instead of live step-by-step progress")
    args = ap.parse_args(argv)
    if not args.profile and not args.task:
        ap.error("one of --profile or --task is required")
    try:
        return _dispatch_profile(args)
    except MissingLocalPackageError as exc:
        print(f"[!] local profile unavailable: {exc}", file=sys.stderr)
        return 3


if __name__ == "__main__":
    raise SystemExit(main())
