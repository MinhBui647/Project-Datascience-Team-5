"""Shared helpers for crawler source adapters: capture plans, receipts, checkpoints.

Pure core code: no browser imports, no source-specific connectors.
"""

from __future__ import annotations

import hashlib
import json
import os
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Iterable

from crawlers.contracts.manifests import CaptureArtifact, CaptureManifest

DEFAULT_HF_REPO_ID = os.environ.get("HF_REPO_ID", "Toibinguz/epl-premier-league-dataset")


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def log_progress(source: str, step: str, message: str) -> None:
    """Print an unbuffered, encoding-safe progress line for live crawler tracking."""
    line = f"[{source}] [{step}] {message}"
    try:
        print(line, flush=True)
    except UnicodeEncodeError:
        print(line.encode("ascii", errors="replace").decode("ascii"), flush=True)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def write_json_atomic(path: Path, value: Any) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)
    return path


def read_json(path: Path) -> Any:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except Exception:
        return None


@dataclass(frozen=True)
class CapturePlan:
    source_id: str
    scope: str
    mode: str
    season_label: str
    items: tuple[dict[str, Any], ...]
    notes: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "source_id": self.source_id,
            "scope": self.scope,
            "mode": self.mode,
            "season_label": self.season_label,
            "items": list(self.items),
            "notes": self.notes,
        }


class CaptureBuilder:
    """Collect verified files and assemble a versioned CaptureManifest."""

    def __init__(self, *, source: str, scope: str, mode: str, data_dir: Path,
                 capture_work_dir: Path, hf_repo_id: str = DEFAULT_HF_REPO_ID,
                 worker_id: int | None = None) -> None:
        self.source = source
        self.scope = scope
        self.mode = mode
        self.data_dir = Path(data_dir)
        self.capture_work_dir = Path(capture_work_dir) / source
        self.hf_repo_id = hf_repo_id
        self.worker_id = worker_id
        self.worker_suffix = f".worker{worker_id}" if worker_id is not None else ""
        self.artifacts: list[CaptureArtifact] = []
        self.state_path = self.capture_work_dir / f"capture_state{self.worker_suffix}.json"
        self.state: dict[str, Any] = read_json(self.state_path) or {}

    # ---- relative/hf paths ----
    def _rel(self, path: Path) -> str:
        path = Path(path).resolve()
        try:
            return path.relative_to(self.data_dir.resolve()).as_posix()
        except ValueError:
            return path.name

    # ---- checkpoint ----
    @staticmethod
    def checkpoint_key(source_record_id: str, artifact_kind: str, artifact_version: str = "1") -> str:
        return f"{source_record_id}|{artifact_kind}|{artifact_version}"

    def is_completed(self, source_record_id: str, artifact_kind: str, artifact_version: str = "1",
                     path: Path | None = None) -> bool:
        entry = self.state.get(self.checkpoint_key(source_record_id, artifact_kind, artifact_version))
        if not entry:
            return False
        if path is not None and entry.get("sha256") != sha256_file(Path(path)):
            return False
        return True

    def add_file(self, path: Path, artifact_kind: str, *, hf_path: str | None = None,
                 source_record_id: str = "", artifact_version: str = "1",
                 size_bytes: int | None = None, sha256: str | None = None,
                 persist: bool = True) -> CaptureArtifact:
        path = Path(path)
        if not path.is_file():
            raise FileNotFoundError(f"capture artifact missing on disk: {path}")
        rel = self._rel(path)
        artifact = CaptureArtifact(
            source=self.source, scope=self.scope, artifact_kind=artifact_kind,
            relative_path=rel, hf_path=hf_path or rel,
            size_bytes=path.stat().st_size if size_bytes is None else int(size_bytes),
            sha256=sha256_file(path) if sha256 is None else str(sha256),
            source_record_id=source_record_id,
            artifact_version=artifact_version,
        )
        artifact.validate()
        self.artifacts.append(artifact)
        self.state[self.checkpoint_key(source_record_id, artifact_kind, artifact_version)] = {
            "relative_path": rel, "sha256": artifact.sha256, "completed_at": utc_now(),
        }
        if persist:
            # Persist each verified artifact immediately unless caller commits once via build().
            self.save_state()
        return artifact

    def build(self, *, capture_id: str, completed: bool = True, hf_commit_sha: str | None = None,
              blocked_reason: str | None = None, up_to_date: bool = False) -> CaptureManifest:
        manifest = CaptureManifest(
            capture_id=capture_id, source=self.source, scope=self.scope, mode=self.mode,
            hf_repo_id=self.hf_repo_id, hf_commit_sha=hf_commit_sha, completed=completed,
            artifacts=tuple(self.artifacts), created_at_utc=utc_now(), blocked_reason=blocked_reason,
            up_to_date=up_to_date,
        )
        manifest.validate()
        self.capture_work_dir.mkdir(parents=True, exist_ok=True)
        write_json_atomic(self.state_path, self.state)
        write_json_atomic(
            self.capture_work_dir / f"capture_manifest_{capture_id}{self.worker_suffix}.json",
            manifest.to_dict(),
        )
        return manifest

    def save_state(self) -> None:
        write_json_atomic(self.state_path, self.state)


def resolve_active_sources(profile: str) -> tuple[str, ...]:
    from crawlers.contracts.registry import active_sources_for_profile

    return active_sources_for_profile(profile)


def iter_batches(items: Iterable[Any], size: int) -> Iterable[list[Any]]:
    batch: list[Any] = []
    for item in items:
        batch.append(item)
        if len(batch) >= size:
            yield batch
            batch = []
    if batch:
        yield batch


def sleep_between(seconds: float) -> None:
    if seconds > 0:
        time.sleep(seconds)


HttpGetter = Callable[..., bytes]


def default_http_get(url: str, headers: dict[str, str] | None = None, timeout: int = 30, retries: int = 1) -> bytes:
    import requests

    last_exc: Exception | None = None
    for attempt in range(max(1, retries + 1)):
        try:
            response = requests.get(url, headers=headers or {}, timeout=timeout)
            response.raise_for_status()
            return response.content
        except requests.RequestException as exc:
            last_exc = exc
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code is not None and 400 <= status_code < 500 and status_code != 429:
                raise
            if attempt < retries:
                time.sleep(2.0)
    assert last_exc is not None
    raise last_exc