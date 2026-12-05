from __future__ import annotations
from dataclasses import dataclass, field
from typing import Any, Callable, Mapping, Protocol, runtime_checkable
from crawlers.paths import RuntimePaths
from .manifests import CaptureManifest

@runtime_checkable
class CrawlerSourceAdapter(Protocol):
    source_id: str
    scope: str
    supported_modes: tuple[str, ...]

    def plan(self, *, mode: str, paths: RuntimePaths, season_label: str='2026_2027') -> dict[str, Any]:
        """Dry-run discovery/plan with zero network/browser side effects and zero canonical writes."""

    def execute(self, *, mode: str, paths: RuntimePaths, season_label: str='2026_2027', sync_hf: bool=False, worker_id: int | None=None) -> CaptureManifest:
        """Execute crawl/capture and emit a validated CaptureManifest."""

@dataclass(frozen=True)
class LocalProvider:
    """Descriptor returned lazily by an internal private execution subtree."""
    package_name: str
    package_version: str
    git_commit: str
    min_core_version: str
    max_core_version: str
    git_dirty: bool | None = None
    subtree_commits: Mapping[str, str] = field(default_factory=dict)
    subtree_dirty: Mapping[str, bool | None] = field(default_factory=dict)
    crawler_factories: Mapping[str, Callable[..., CrawlerSourceAdapter]] = field(default_factory=dict)
