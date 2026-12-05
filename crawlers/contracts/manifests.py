from __future__ import annotations
import json
import re
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any
from .versioning import CONTRACT_SCHEMA_VERSION, CORE_VERSION
_SHA256_RE = re.compile('^[0-9a-f]{64}$')
_SHA40_RE = re.compile('^[0-9a-f]{40}$')
VALID_ARTIFACT_KINDS = frozenset({'raw_html', 'response_body', 'api_json', 'extracted_json', 'csv', 'archive_tar_gz', 'csv_gz'})
RAW_ONLY_KINDS = frozenset({'raw_html', 'response_body', 'api_json', 'csv', 'archive_tar_gz', 'csv_gz'})
VALID_COVERAGE_MODES = frozenset({'full', 'ci_only', 'degraded'})
VALID_PROFILES = frozenset({'ci', 'local', 'history_restore'})

def _check_sha256(value: str, label: str) -> None:
    if not isinstance(value, str) or not _SHA256_RE.fullmatch(value):
        raise ValueError(f'{label} must be a 64-char lowercase hex sha256 digest, got {value!r}')

def _check_sha40(value: str, label: str) -> None:
    if not isinstance(value, str) or not _SHA40_RE.fullmatch(value):
        raise ValueError(f'{label} must be a pinned 40-char lowercase hex revision SHA, got {value!r}')

@dataclass(frozen=True)
class CaptureArtifact:
    source: str
    scope: str
    artifact_kind: str
    relative_path: str
    hf_path: str
    size_bytes: int
    sha256: str
    source_record_id: str = ''
    artifact_version: str = '1'

    def validate(self) -> None:
        if self.scope not in ('ci', 'local'):
            raise ValueError(f'Invalid capture scope: {self.scope!r}')
        if self.artifact_kind not in VALID_ARTIFACT_KINDS:
            raise ValueError(f'Invalid artifact_kind: {self.artifact_kind!r}')
        if self.artifact_kind == 'raw_html' and self.relative_path.lower().endswith('.json'):
            raise ValueError("Extracted/API JSON must not be labeled artifact_kind='raw_html'")
        if self.artifact_kind == 'extracted_json' and self.relative_path.lower().endswith(('.html', '.htm')):
            raise ValueError("Raw HTML must not be labeled artifact_kind='extracted_json'")
        if self.size_bytes < 0:
            raise ValueError(f'Negative artifact size: {self.size_bytes}')
        _check_sha256(self.sha256, f'artifact[{self.relative_path}].sha256')

@dataclass(frozen=True)
class CaptureManifest:
    capture_id: str
    source: str
    scope: str
    mode: str
    hf_repo_id: str
    hf_commit_sha: str | None
    completed: bool
    artifacts: tuple[CaptureArtifact, ...]
    created_at_utc: str
    blocked_reason: str | None = None
    core_version: str = CORE_VERSION
    schema_version: str = CONTRACT_SCHEMA_VERSION
    up_to_date: bool = False

    def validate(self) -> None:
        if self.scope not in ('ci', 'local'):
            raise ValueError(f'Invalid capture scope: {self.scope!r}')
        if self.mode not in ('daily', 'history', 'backfill'):
            raise ValueError(f'Invalid capture mode: {self.mode!r}')
        for artifact in self.artifacts:
            artifact.validate()
        if self.completed:
            if self.blocked_reason:
                raise ValueError('Completed capture cannot set blocked_reason')
            if not self.artifacts and not self.up_to_date:
                raise ValueError('Completed capture requires at least one verified artifact')
            if self.hf_commit_sha is not None:
                _check_sha40(self.hf_commit_sha, 'hf_commit_sha')

    def to_dict(self) -> dict[str, Any]:
        self.validate()
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> CaptureManifest:
        artifacts = tuple((CaptureArtifact(**a) for a in raw['artifacts']))
        obj = cls(capture_id=raw['capture_id'], source=raw['source'], scope=raw['scope'], mode=raw['mode'], hf_repo_id=raw['hf_repo_id'], hf_commit_sha=raw.get('hf_commit_sha'), completed=bool(raw['completed']), artifacts=artifacts, created_at_utc=raw['created_at_utc'], blocked_reason=raw.get('blocked_reason'), core_version=raw.get('core_version', CORE_VERSION), schema_version=raw.get('schema_version', CONTRACT_SCHEMA_VERSION), up_to_date=bool(raw.get('up_to_date', False)))
        obj.validate()
        return obj

@dataclass(frozen=True)
class RunReceipt:
    run_id: str
    profile: str
    core_version: str
    core_commit: str
    local_version: str | None
    local_commit: str | None
    local_compat_status: str
    coverage_mode: str
    bronze_revision: str | None
    created_at_utc: str
    notes: str = ''
    schema_version: str = CONTRACT_SCHEMA_VERSION
    private_crawlers_version: str | None = None
    private_crawlers_commit: str | None = None
    private_crawlers_dirty: bool | None = None
    private_sources_version: str | None = None
    private_sources_commit: str | None = None
    private_sources_dirty: bool | None = None

    def validate(self) -> None:
        if self.profile not in VALID_PROFILES:
            raise ValueError(f'Invalid run profile: {self.profile!r}')
        if self.coverage_mode not in VALID_COVERAGE_MODES:
            raise ValueError(f'Invalid coverage_mode: {self.coverage_mode!r}')
        if self.local_compat_status not in ('not_requested', 'compatible', 'incompatible'):
            raise ValueError(f'Invalid local_compat_status: {self.local_compat_status!r}')
        if self.local_compat_status == 'not_requested':
            for field_name in ('local_commit', 'private_crawlers_commit', 'private_crawlers_dirty', 'private_sources_commit', 'private_sources_dirty'):
                if getattr(self, field_name) is not None:
                    raise ValueError(f"{field_name} must be None when local_compat_status is 'not_requested'")
        for field_name in ('private_crawlers_commit', 'private_sources_commit'):
            val = getattr(self, field_name)
            if val is not None and val != 'unknown':
                _check_sha40(val, field_name)
        if self.bronze_revision is not None:
            _check_sha40(self.bronze_revision, 'bronze_revision')

    def to_dict(self) -> dict[str, Any]:
        self.validate()
        return asdict(self)

    def write_json(self, path: Path) -> Path:
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(self.to_dict(), ensure_ascii=False, indent=2), encoding='utf-8')
        return path
