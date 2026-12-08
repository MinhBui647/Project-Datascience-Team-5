"""Shared Hugging Face upload/verify gateway for the unified Crawl entrypoint.

The ``huggingface_hub`` client is imported lazily, so CI imports stay
browser-free and network-free until an upload is explicitly requested. Every
capture is re-hashed on disk before it is handed to the Hub, and a capture is
only reported complete once artifact/revision/hash are all verified.
"""

from __future__ import annotations

import hashlib
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Sequence

from crawlers.contracts.manifests import CaptureArtifact, CaptureManifest
from crawlers.sources.base import log_progress, read_json, sha256_file, write_json_atomic
from crawlers.paths import ROOT

DEFAULT_HF_REPO_ID = os.environ.get("HF_REPO_ID", "Toibinguz/epl-premier-league-dataset")
_TOKEN_FALLBACK = "access_token_hf.txt"


def resolve_hf_token(token: str | None = None) -> str | None:
    if token and token.strip():
        return token.strip()
    env = (os.environ.get("HF_TOKEN") or os.environ.get("HUGGINGFACE_HUB_TOKEN") or "").strip()
    if env:
        return env
    for fallback in (ROOT / ".local" / _TOKEN_FALLBACK, ROOT / _TOKEN_FALLBACK):
        if fallback.exists():
            value = fallback.read_text(encoding="utf-8").strip()
            if value:
                return value.splitlines()[0].strip()
    return None


def list_hf_files(
    prefix: str = "",
    *,
    repo_id: str | None = None,
    token: str | None = None,
    revision: str | None = None,
) -> dict[str, int]:
    """List files on HF under ``prefix`` as ``{hf_path: size_bytes}``; returns ``{}`` if absent."""
    from huggingface_hub import HfApi
    from huggingface_hub.hf_api import RepoFile

    resolved_repo = repo_id or DEFAULT_HF_REPO_ID
    resolved_rev = revision or os.environ.get("HF_REVISION") or None
    api = HfApi(token=resolve_hf_token(token))
    clean_prefix = prefix.strip("/")
    try:
        items = list(
            api.list_repo_tree(
                repo_id=resolved_repo,
                repo_type="dataset",
                path_in_repo=clean_prefix or None,
                recursive=True,
                revision=resolved_rev,
            )
        )
    except Exception as exc:  # noqa: BLE001
        name = type(exc).__name__
        if name in ("EntryNotFoundError", "RemoteEntryNotFoundError"):
            return {}
        raise
    out: dict[str, int] = {}
    for item in items:
        if isinstance(item, RepoFile):
            out[item.path] = int(getattr(item, "size", 0) or 0)
    return out


def download_hf_file(
    hf_path: str,
    dest: Path,
    *,
    repo_id: str | None = None,
    token: str | None = None,
    revision: str | None = None,
) -> Path | None:
    """Download a single ``hf_path`` from HF into ``dest``; returns ``None`` if absent."""
    import shutil
    import tempfile
    from huggingface_hub import hf_hub_download

    resolved_repo = repo_id or DEFAULT_HF_REPO_ID
    resolved_rev = revision or os.environ.get("HF_REVISION") or None
    dest = Path(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent, prefix=".hf_dl_") as cache_dir:
        try:
            cached = hf_hub_download(
                repo_id=resolved_repo,
                repo_type="dataset",
                filename=hf_path.lstrip("/"),
                token=resolve_hf_token(token),
                revision=resolved_rev,
                local_dir=cache_dir,
            )
            shutil.copy2(cached, dest)
            return dest
        except Exception as exc:  # noqa: BLE001
            name = type(exc).__name__
            if name in ("EntryNotFoundError", "RemoteEntryNotFoundError"):
                return None
            raise


def verify_artifacts(artifacts: Sequence[CaptureArtifact], data_dir: Path) -> tuple[bool, list[str]]:
    """Re-hash each artifact against its recorded digest; never trust the manifest alone."""
    data_dir = Path(data_dir)

    def _check_one(artifact: CaptureArtifact) -> str | None:
        path = data_dir / artifact.relative_path
        if not path.is_file():
            return f"missing:{artifact.relative_path}"
        if path.stat().st_size != artifact.size_bytes:
            return f"size:{artifact.relative_path}"
        if sha256_file(path) != artifact.sha256:
            return f"sha256:{artifact.relative_path}"
        return None

    if len(artifacts) > 20:
        from concurrent.futures import ThreadPoolExecutor

        with ThreadPoolExecutor(max_workers=16) as pool:
            problems = [err for err in pool.map(_check_one, artifacts) if err]
    else:
        problems = [err for err in (_check_one(a) for a in artifacts) if err]
    return (not problems, problems)


def upload_capture(
    manifest: CaptureManifest,
    data_dir: Path,
    *,
    repo_id: str | None = None,
    token: str | None = None,
    commit_message: str | None = None,
    revision: str | None = None,
) -> str:
    """Upload every verified artifact of ``manifest`` in one commit; return the commit SHA.

    A single ``create_commit`` records all artifacts under one revision, so a
    capture maps to exactly one HF commit regardless of artifact count.
    """
    if not manifest.artifacts:
        raise RuntimeError("refusing to upload a capture with no artifacts")
    ok, problems = verify_artifacts(manifest.artifacts, data_dir)
    if not ok:
        raise RuntimeError(f"refusing to upload unverified capture {manifest.capture_id}: {problems[:5]}")

    from huggingface_hub import CommitOperationAdd, HfApi

    resolved_repo = repo_id or manifest.hf_repo_id or DEFAULT_HF_REPO_ID
    resolved_rev = revision or os.environ.get("HF_REVISION") or None
    resolved_token = resolve_hf_token(token)
    if not resolved_token:
        raise RuntimeError("Missing HF token (set HF_TOKEN or save it in .local/access_token_hf.txt)")
    api = HfApi(token=resolved_token)
    total_bytes = sum(a.size_bytes for a in manifest.artifacts)
    total_mb = total_bytes / (1024 * 1024)
    rev_label = resolved_rev or "main"
    log_progress(
        manifest.source,
        "HF Upload",
        f"Dang upload {len(manifest.artifacts)} file ({total_mb:.2f} MB) len {resolved_repo} (branch={rev_label})...",
    )
    for idx, artifact in enumerate(manifest.artifacts, 1):
        if idx <= 10 or idx == len(manifest.artifacts):
            log_progress(
                manifest.source,
                "HF Upload",
                f"  [{idx}/{len(manifest.artifacts)}] {artifact.hf_path} ({artifact.size_bytes / 1024:.1f} KB)",
            )
        elif idx == 11:
            log_progress(
                manifest.source,
                "HF Upload",
                f"  ... va {len(manifest.artifacts) - 11} file khac ...",
            )
    def _make_op(artifact: CaptureArtifact) -> CommitOperationAdd:
        return CommitOperationAdd(
            path_in_repo=artifact.hf_path,
            path_or_fileobj=str(Path(data_dir) / artifact.relative_path),
        )

    total_ops = len(manifest.artifacts)
    base_message = commit_message or f"crawl {manifest.capture_id}: {manifest.source} ({total_ops} artifact(s))"
    batch_size = 200
    artifact_batches = [
        manifest.artifacts[i : i + batch_size]
        for i in range(0, total_ops, batch_size)
    ]

    commit_oid = None
    for b_idx, batch_artifacts in enumerate(artifact_batches, 1):
        msg = base_message if len(artifact_batches) == 1 else f"{base_message} [batch {b_idx}/{len(artifact_batches)}]"
        if len(batch_artifacts) > 20:
            from concurrent.futures import ThreadPoolExecutor

            with ThreadPoolExecutor(max_workers=16) as pool:
                batch_ops = list(pool.map(_make_op, batch_artifacts))
        else:
            batch_ops = [_make_op(a) for a in batch_artifacts]
        if len(artifact_batches) > 1:
            log_progress(manifest.source, "HF Upload", f"Dang commit batch {b_idx}/{len(artifact_batches)} ({len(batch_ops)} file)...")
        info = api.create_commit(
            repo_id=resolved_repo,
            repo_type="dataset",
            operations=batch_ops,
            commit_message=msg,
            revision=resolved_rev,
        )
        commit_oid = getattr(info, "oid", None)
        if not commit_oid:
            raise RuntimeError(f"upload of {manifest.capture_id} produced no commit revision")
    log_progress(
        manifest.source,
        "HF Upload",
        f"Hoan tat commit {commit_oid} -> https://huggingface.co/datasets/{resolved_repo}/commit/{commit_oid}",
    )
    return str(commit_oid)


def with_hf_commit(manifest: CaptureManifest, hf_commit_sha: str) -> CaptureManifest:
    """Return a validated copy of ``manifest`` carrying the upload revision."""
    payload = manifest.to_dict()
    payload["hf_commit_sha"] = hf_commit_sha
    return CaptureManifest.from_dict(payload)


def _season_tokens(season_label: str) -> tuple[str, str, str]:
    parts = season_label.replace("-", "_").split("_")
    start = int(parts[0])
    code = f"{start % 100:02d}{(start + 1) % 100:02d}"
    season_tag = f"{start}_{start + 1}"
    return code, season_tag, f"{season_tag}_new"


def _source_sync_targets(sources: Sequence[str], season_label: str) -> tuple[list[str], list[str]]:
    code, season_tag, season_prefix = _season_tokens(season_label)
    exact: list[str] = []
    prefixes: list[str] = []
    seen_exact: set[str] = set()
    seen_prefix: set[str] = set()

    def _add_exact(path: str) -> None:
        if path not in seen_exact:
            seen_exact.add(path)
            exact.append(path)

    def _add_prefix(prefix: str) -> None:
        clean = prefix.strip("/")
        if clean not in seen_prefix:
            seen_prefix.add(clean)
            prefixes.append(clean)

    for src in sources:
        if src == "football_data":
            _add_exact(f"{season_prefix}/football_data_raw_{code}.csv")
            _add_exact(f"raw_data/football_data_co_uk/football_data_raw_{code}.csv")
        elif src == "fpl":
            _add_exact(f"{season_prefix}/fpl_bootstrap_latest.json")
            _add_exact(f"{season_prefix}/fpl_fixtures_latest.json")
            _add_exact("raw_data/fpl_api/fpl_bootstrap_latest.json")
            _add_exact("raw_data/fpl_api/fpl_fixtures_latest.json")
        elif src == "open_meteo":
            _add_exact(f"{season_prefix}/weather_cache_{season_tag}.json")
            _add_exact(f"raw_data/open_meteo/weather_cache_{season_tag}.json")
        elif src == "fotmob":
            _add_exact(f"{season_prefix}/fotmob_fixtures_{season_tag}.json")
            _add_exact(f"raw_data/sofascore/fotmob_fixtures_{season_tag}.json")
            _add_prefix(f"{season_prefix}/matches/fotmob")
        elif src == "whoscored":
            _add_exact(f"{season_prefix}/schedule_{code}.json")
            _add_prefix(f"{season_prefix}/matches/whoscored")
    return exact, prefixes


def _normalize_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _extract_repo_meta(item: Any) -> dict[str, Any] | None:
    path = getattr(item, "path", None) or getattr(item, "rfilename", None)
    size = getattr(item, "size", None)
    if not path or size is None:
        return None
    lfs = getattr(item, "lfs", None)
    sha256 = lfs.get("sha256") if isinstance(lfs, dict) else getattr(lfs, "sha256", None)
    lc = getattr(item, "last_commit", None)
    committed_at = _normalize_utc(getattr(lc, "date", None) if lc is not None else None)
    return {
        "size": int(size),
        "sha256": str(sha256) if sha256 else None,
        "blob_id": getattr(item, "blob_id", None),
        "committed_at": committed_at,
    }


def _fetch_remote_meta(
    exact_files: Sequence[str],
    dir_prefixes: Sequence[str],
    *,
    repo_id: str | None = None,
    token: str | None = None,
    revision: str | None = None,
) -> dict[str, dict[str, Any]]:
    from huggingface_hub import HfApi

    resolved_repo = repo_id or DEFAULT_HF_REPO_ID
    resolved_rev = revision or os.environ.get("HF_REVISION") or None
    api = HfApi(token=resolve_hf_token(token))
    out: dict[str, dict[str, Any]] = {}

    if exact_files:
        try:
            infos = api.get_paths_info(
                repo_id=resolved_repo,
                repo_type="dataset",
                paths=list(exact_files),
                expand=True,
                revision=resolved_rev,
            )
            for item in infos:
                meta = _extract_repo_meta(item)
                if meta is not None:
                    out[item.path] = meta
        except Exception as exc:  # noqa: BLE001
            if type(exc).__name__ not in ("EntryNotFoundError", "RemoteEntryNotFoundError"):
                raise

    for prefix in dir_prefixes:
        try:
            tree = api.list_repo_tree(
                repo_id=resolved_repo,
                repo_type="dataset",
                path_in_repo=prefix,
                recursive=True,
                expand=True,
                revision=resolved_rev,
            )
            for item in tree:
                meta = _extract_repo_meta(item)
                if meta is not None:
                    out[item.path] = meta
        except Exception as exc:  # noqa: BLE001
            if type(exc).__name__ not in ("EntryNotFoundError", "RemoteEntryNotFoundError"):
                raise
    return out


def _local_matches_remote(local_path: Path, meta: dict[str, Any]) -> bool:
    if not local_path.is_file() or local_path.stat().st_size != int(meta.get("size", -1)):
        return False
    remote_sha256 = meta.get("sha256")
    remote_blob = meta.get("blob_id")
    if not remote_sha256 and not remote_blob:
        return True
    data = local_path.read_bytes()
    if remote_sha256:
        return hashlib.sha256(data).hexdigest() == remote_sha256
    git_blob = hashlib.sha1(f"blob {len(data)}\0".encode("ascii") + data).hexdigest()
    return git_blob == remote_blob


def _is_valid_sync_candidate(hf_path: str, size: int) -> bool:
    if size <= 0:
        return False
    if "/matches/whoscored/" in hf_path:
        return hf_path.endswith(".html") and size > 5000
    if "/matches/fotmob/" in hf_path:
        return hf_path.endswith(".json") and Path(hf_path).stem.isdigit()
    return True


def sync_hf_to_bronze(
    bronze_dir: Path,
    *,
    sources: Sequence[str],
    season_label: str = "2026_2027",
    repo_id: str | None = None,
    token: str | None = None,
    revision: str | None = None,
    remote_meta_getter: Callable[[Sequence[str], Sequence[str]], dict[str, dict[str, Any]]] | None = None,
    file_downloader: Callable[[str, Path], Path | None] | None = None,
) -> dict[str, Any]:
    """Pull missing or newer HF bronze files into local ``bronze_dir`` before crawling."""
    bronze = Path(bronze_dir)
    bronze.mkdir(parents=True, exist_ok=True)
    exact_files, dir_prefixes = _source_sync_targets(sources, season_label)
    if not exact_files and not dir_prefixes:
        return {"checked": 0, "pulled": 0, "pulled_paths": []}

    getter = remote_meta_getter or (
        lambda ex, pf: _fetch_remote_meta(ex, pf, repo_id=repo_id, token=token, revision=revision)
    )
    downloader = file_downloader or (
        lambda hp, dest: download_hf_file(hp, dest, repo_id=repo_id, token=token, revision=revision)
    )
    remote_meta = getter(exact_files, dir_prefixes)
    exact_set = set(exact_files)

    candidates: list[tuple[str, dict[str, Any]]] = []
    for hf_path, meta in sorted(remote_meta.items()):
        if hf_path not in exact_set and not any(hf_path.startswith(f"{pf}/") for pf in dir_prefixes):
            continue
        if not _is_valid_sync_candidate(hf_path, int(meta.get("size", 0))):
            continue
        if "/matches/whoscored/" in hf_path:
            rel_ws = hf_path.split("/matches/whoscored/", 1)[1]
            if not rel_ws.startswith(("played/", "upcoming/")):
                continue
        candidates.append((hf_path, meta))

    def _should_pull(item: tuple[str, dict[str, Any]]) -> str | None:
        hf_path, meta = item
        lp = bronze / hf_path
        if not lp.is_file() or lp.stat().st_size == 0:
            return hf_path
        if hf_path.endswith(".html") and lp.stat().st_size <= 5000:
            return hf_path
        committed_at = _normalize_utc(meta.get("committed_at"))
        if committed_at is None:
            return None
        local_mtime = datetime.fromtimestamp(lp.stat().st_mtime, tz=timezone.utc)
        if committed_at > local_mtime and not _local_matches_remote(lp, meta):
            return hf_path
        return None

    if len(candidates) > 20:
        with ThreadPoolExecutor(max_workers=16) as pool:
            to_pull = [hp for hp in pool.map(_should_pull, candidates) if hp]
    else:
        to_pull = [hp for hp in (_should_pull(c) for c in candidates) if hp]

    def _pull_one(hf_path: str) -> str | None:
        dest = bronze / hf_path
        if "weather_cache_" in Path(hf_path).name and dest.is_file():
            tmp = dest.with_suffix(".hf_tmp.json")
            try:
                got = downloader(hf_path, tmp)
                if got and tmp.is_file():
                    local_data = read_json(dest)
                    remote_data = read_json(tmp)
                    if isinstance(local_data, dict) and isinstance(remote_data, dict):
                        write_json_atomic(dest, {**local_data, **remote_data})
                        return hf_path
            finally:
                tmp.unlink(missing_ok=True)
            return None
        got = downloader(hf_path, dest)
        return hf_path if got else None

    if len(to_pull) > 1:
        with ThreadPoolExecutor(max_workers=8) as pool:
            pulled = [hp for hp in pool.map(_pull_one, to_pull) if hp]
    else:
        pulled = [hp for hp in (_pull_one(hp) for hp in to_pull) if hp]

    log_progress(
        "sync",
        "HF -> Bronze",
        f"Kiem tra {len(candidates)} file tren HF | Keo ve {len(pulled)} file moi/thieu vao {bronze}",
    )
    return {"checked": len(candidates), "pulled": len(pulled), "pulled_paths": pulled}


def sync_bronze_to_hf(
    bronze_dir: Path,
    *,
    sources: Sequence[str],
    season_label: str = "2026_2027",
    repo_id: str | None = None,
    token: str | None = None,
    revision: str | None = None,
    remote_meta_getter: Callable[[Sequence[str], Sequence[str]], dict[str, dict[str, Any]]] | None = None,
    committer: Callable[[list[Any], str], str] | None = None,
) -> dict[str, Any]:
    """Push any missing or locally newer ``bronze_dir`` files for ``sources`` up to HF."""
    bronze = Path(bronze_dir)
    if not bronze.exists():
        return {"checked": 0, "uploaded": 0, "commits": []}

    exact_files, dir_prefixes = _source_sync_targets(sources, season_label)
    local_candidates: list[tuple[str, Path]] = []
    seen_rel: set[str] = set()

    def _add_local(rel: str, path: Path) -> None:
        if rel not in seen_rel and path.is_file() and _is_valid_sync_candidate(rel, path.stat().st_size):
            seen_rel.add(rel)
            local_candidates.append((rel, path))

    for rel in exact_files:
        _add_local(rel, bronze / rel)
    for pf in dir_prefixes:
        root = bronze / pf
        if not root.exists():
            continue
        for p in sorted(root.rglob("*")):
            if p.is_file():
                _add_local(p.relative_to(bronze).as_posix(), p)

    if not local_candidates:
        return {"checked": 0, "uploaded": 0, "commits": []}

    getter = remote_meta_getter or (
        lambda ex, pf: _fetch_remote_meta(ex, pf, repo_id=repo_id, token=token, revision=revision)
    )
    remote_meta = getter(exact_files, dir_prefixes)

    def _needs_push(item: tuple[str, Path]) -> tuple[str, Path] | None:
        rel, lp = item
        meta = remote_meta.get(rel)
        if meta is None:
            return item
        committed_at = _normalize_utc(meta.get("committed_at"))
        local_mtime = datetime.fromtimestamp(lp.stat().st_mtime, tz=timezone.utc)
        if committed_at is not None and local_mtime < committed_at:
            return None
        if not _local_matches_remote(lp, meta):
            return item
        return None

    if len(local_candidates) > 20:
        with ThreadPoolExecutor(max_workers=16) as pool:
            to_push = [it for it in pool.map(_needs_push, local_candidates) if it]
    else:
        to_push = [it for it in (_needs_push(it) for it in local_candidates) if it]

    if not to_push:
        log_progress("sync", "Bronze -> HF", f"Bronze va HF da dong bo ({len(local_candidates)} file kiem tra, 0 file can day).")
        return {"checked": len(local_candidates), "uploaded": 0, "commits": []}

    from huggingface_hub import CommitOperationAdd, HfApi

    resolved_repo = repo_id or DEFAULT_HF_REPO_ID
    resolved_rev = revision or os.environ.get("HF_REVISION") or None
    if committer is None:
        resolved_token = resolve_hf_token(token)
        if not resolved_token:
            raise RuntimeError("Missing HF token (set HF_TOKEN or save it in .local/access_token_hf.txt)")
        api = HfApi(token=resolved_token)

        def _default_commit(ops: list[Any], msg: str) -> str:
            info = api.create_commit(
                repo_id=resolved_repo,
                repo_type="dataset",
                operations=ops,
                commit_message=msg,
                revision=resolved_rev,
            )
            oid = getattr(info, "oid", None)
            if not oid:
                raise RuntimeError("HF commit returned no revision OID")
            return str(oid)

        commit_fn = _default_commit
    else:
        commit_fn = committer

    log_progress("sync", "Bronze -> HF", f"Dang day bo sung {len(to_push)} file tu bronze len {resolved_repo}...")
    batch_size = 200
    batches = [to_push[i : i + batch_size] for i in range(0, len(to_push), batch_size)]
    commits: list[str] = []
    for b_idx, batch in enumerate(batches, 1):
        with ThreadPoolExecutor(max_workers=min(16, max(1, len(batch)))) as pool:
            ops = list(pool.map(lambda it: CommitOperationAdd(path_in_repo=it[0], path_or_fileobj=str(it[1])), batch))
        msg = f"sync bronze delta to HF ({len(ops)} file)" if len(batches) == 1 else f"sync bronze delta to HF [batch {b_idx}/{len(batches)}]"
        oid = commit_fn(ops, msg)
        commits.append(oid)
        log_progress("sync", "Bronze -> HF", f"  Batch {b_idx}/{len(batches)} -> commit {oid[:8]} ({len(ops)} file)")
    return {"checked": len(local_candidates), "uploaded": len(to_push), "commits": commits}
