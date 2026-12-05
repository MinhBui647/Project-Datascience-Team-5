"""Shared Hugging Face upload/verify gateway for the unified Crawl entrypoint.

The ``huggingface_hub`` client is imported lazily, so CI imports stay
browser-free and network-free until an upload is explicitly requested. Every
capture is re-hashed on disk before it is handed to the Hub, and a capture is
only reported complete once artifact/revision/hash are all verified.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Sequence

from crawlers.contracts.manifests import CaptureArtifact, CaptureManifest
from crawlers.sources.base import log_progress, sha256_file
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
    problems: list[str] = []
    data_dir = Path(data_dir)
    for artifact in artifacts:
        path = data_dir / artifact.relative_path
        if not path.is_file():
            problems.append(f"missing:{artifact.relative_path}")
            continue
        if path.stat().st_size != artifact.size_bytes:
            problems.append(f"size:{artifact.relative_path}")
        if sha256_file(path) != artifact.sha256:
            problems.append(f"sha256:{artifact.relative_path}")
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
    operations = [
        CommitOperationAdd(
            path_in_repo=artifact.hf_path,
            path_or_fileobj=str(Path(data_dir) / artifact.relative_path),
        )
        for artifact in manifest.artifacts
    ]
    base_message = commit_message or f"crawl {manifest.capture_id}: {manifest.source} ({len(operations)} artifact(s))"
    batch_size = 200
    if len(operations) <= batch_size:
        batches = [operations]
    else:
        batches = [operations[i : i + batch_size] for i in range(0, len(operations), batch_size)]

    commit_oid = None
    for b_idx, batch_ops in enumerate(batches, 1):
        msg = base_message if len(batches) == 1 else f"{base_message} [batch {b_idx}/{len(batches)}]"
        if len(batches) > 1:
            log_progress(manifest.source, "HF Upload", f"Dang commit batch {b_idx}/{len(batches)} ({len(batch_ops)} file)...")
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
