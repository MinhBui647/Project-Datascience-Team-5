from __future__ import annotations
import importlib
import inspect
from datetime import datetime, timezone
from pathlib import Path
from typing import Mapping
from crawlers.paths import ROOT
from .adapters import LocalProvider
from .manifests import RunReceipt
from .versioning import CORE_VERSION, resolve_detached_git_state, resolve_git_commit
PRIVATE_CRAWLERS_SUBTREE = 'private_crawlers'
PRIVATE_SOURCES_SUBTREE = 'private_sources'
PRIVATE_CRAWLERS_PROVIDER_MODULE = 'crawlers.private_crawlers.provider'
PRIVATE_SUBTREE_DIRS: dict[str, Path] = {PRIVATE_CRAWLERS_SUBTREE: Path('crawlers/private_crawlers')}
_PROVIDER_SPECS: dict[str, tuple[str, str, str]] = {'crawlers': (PRIVATE_CRAWLERS_SUBTREE, PRIVATE_CRAWLERS_PROVIDER_MODULE, 'get_crawler_provider')}

class IncompatibleLocalPackageError(RuntimeError):
    """Raised when a private subtree version falls outside core compatibility range."""

class MissingLocalPackageError(RuntimeError):
    """Raised when a local-only profile/source is invoked without the required private subtree."""

def parse_semver(version: str) -> tuple[int, int, int]:
    parts = str(version).strip().split('+')[0].split('-')[0].split('.')
    nums = [int(p) for p in parts[:3]]
    while len(nums) < 3:
        nums.append(0)
    return tuple(nums)

def is_core_compatible(*, core_version: str, min_core_version: str, max_core_version: str) -> bool:
    cur = parse_semver(core_version)
    lo = parse_semver(min_core_version)
    hi = parse_semver(max_core_version)
    return lo <= cur < hi

def verify_local_compatibility(provider: LocalProvider, core_version: str=CORE_VERSION) -> None:
    if not isinstance(provider, LocalProvider):
        raise TypeError(f'Expected LocalProvider, got {type(provider).__name__}')
    if not is_core_compatible(core_version=core_version, min_core_version=provider.min_core_version, max_core_version=provider.max_core_version):
        raise IncompatibleLocalPackageError(f'Private subtree {provider.package_name}=={provider.package_version} supports core [{provider.min_core_version}, {provider.max_core_version}), found core {core_version}')

def resolve_private_subtree_state(subtree_name: str, *, repo_root: Path | None=None) -> tuple[str, bool | None]:
    """Return ``(commit_sha, dirty)`` for a detached private subtree, never reading public HEAD."""
    rel = PRIVATE_SUBTREE_DIRS.get(subtree_name)
    if rel is None:
        raise ValueError(f'Unknown private subtree: {subtree_name!r}')
    root = Path(repo_root) if repo_root is not None else ROOT
    git_dir = root / '.local' / 'private_git' / f'{subtree_name}.git'
    work_tree = root / rel
    return resolve_detached_git_state(git_dir, work_tree)

def _call_provider_factory(factory: object, repo_root: Path | None) -> LocalProvider:
    if not callable(factory):
        raise TypeError(f'Private provider factory is not callable: {factory!r}')
    sig = inspect.signature(factory)
    if 'repo_root' in sig.parameters:
        return factory(repo_root=repo_root)
    return factory()

def _load_subtree_provider(kind: str, *, core_version: str=CORE_VERSION, repo_root: Path | None=None) -> LocalProvider:
    if kind not in _PROVIDER_SPECS:
        raise ValueError(f"Unknown private subtree kind {kind!r}; expected 'crawlers' or 'sources'")
    subtree_name, mod_path, attr_name = _PROVIDER_SPECS[kind]
    try:
        mod = importlib.import_module(mod_path)
    except ModuleNotFoundError as exc:
        missing = exc.name or ''
        if missing == mod_path or mod_path.startswith(f'{missing}.'):
            raise MissingLocalPackageError(f'Private subtree {subtree_name!r} ({mod_path}) is not available. Run `--profile ci` or restore the private subtree inside `pipeline/`.') from exc
        raise
    factory = getattr(mod, attr_name, None)
    if factory is None:
        raise MissingLocalPackageError(f'Private subtree {subtree_name!r} ({mod_path}) does not define {attr_name}().')
    provider = _call_provider_factory(factory, repo_root)
    verify_local_compatibility(provider, core_version=core_version)
    commits = dict(provider.subtree_commits) or {subtree_name: provider.git_commit}
    dirty = dict(provider.subtree_dirty) if provider.subtree_dirty else {subtree_name: provider.git_dirty}
    return LocalProvider(package_name=provider.package_name, package_version=provider.package_version, git_commit=provider.git_commit, min_core_version=provider.min_core_version, max_core_version=provider.max_core_version, git_dirty=provider.git_dirty, subtree_commits=commits, subtree_dirty=dirty, crawler_factories=provider.crawler_factories)

def load_private_crawlers_provider(*, core_version: str=CORE_VERSION, repo_root: Path | None=None) -> LocalProvider:
    """Lazily load and verify ``crawlers.private_crawlers``."""
    return _load_subtree_provider('crawlers', core_version=core_version, repo_root=repo_root)

def _extract_subtree_metadata(*, local_provider: LocalProvider | None, crawlers_provider: LocalProvider | None, sources_provider: LocalProvider | None) -> tuple[tuple[str | None, str | None, bool | None], tuple[str | None, str | None, bool | None], str | None, str | None]:
    pc_ver = pc_sha = pc_dirty = None
    ps_ver = ps_sha = ps_dirty = None
    versions: list[str] = []

    def _apply_one(p: LocalProvider, fallback_name: str | None=None) -> None:
        nonlocal pc_ver, pc_sha, pc_dirty, ps_ver, ps_sha, ps_dirty
        name = fallback_name or p.package_name
        commits: Mapping[str, str] = p.subtree_commits or ({name: p.git_commit} if p.git_commit else {})
        dirties: Mapping[str, bool | None] = p.subtree_dirty or ({name: p.git_dirty} if p.git_dirty is not None else {})
        if PRIVATE_CRAWLERS_SUBTREE in commits:
            pc_ver = p.package_version
            pc_sha = commits[PRIVATE_CRAWLERS_SUBTREE]
            pc_dirty = dirties.get(PRIVATE_CRAWLERS_SUBTREE, p.git_dirty)
        if PRIVATE_SOURCES_SUBTREE in commits:
            ps_ver = p.package_version
            ps_sha = commits[PRIVATE_SOURCES_SUBTREE]
            ps_dirty = dirties.get(PRIVATE_SOURCES_SUBTREE, p.git_dirty)
    if local_provider is not None:
        versions.append(local_provider.package_version)
        _apply_one(local_provider)
    if crawlers_provider is not None:
        versions.append(f'{PRIVATE_CRAWLERS_SUBTREE}=={crawlers_provider.package_version}')
        _apply_one(crawlers_provider, PRIVATE_CRAWLERS_SUBTREE)
    if sources_provider is not None:
        versions.append(f'{PRIVATE_SOURCES_SUBTREE}=={sources_provider.package_version}')
        _apply_one(sources_provider, PRIVATE_SOURCES_SUBTREE)
    local_version = None
    if local_provider is not None:
        local_version = local_provider.package_version
    elif versions:
        local_version = ','.join(versions)
    local_commit: str | None = None
    if pc_sha and ps_sha:
        local_commit = None
    elif local_provider is not None and local_provider.git_commit and (local_provider.package_name != f'{PRIVATE_CRAWLERS_SUBTREE}+{PRIVATE_SOURCES_SUBTREE}'):
        local_commit = local_provider.git_commit
    elif pc_sha and (not ps_sha):
        local_commit = pc_sha
    elif ps_sha and (not pc_sha):
        local_commit = ps_sha
    return ((pc_ver, pc_sha, pc_dirty), (ps_ver, ps_sha, ps_dirty), local_version, local_commit)

def build_run_receipt(*, run_id: str, profile: str, coverage_mode: str, core_repo_root: Path | None=None, local_provider: LocalProvider | None=None, crawlers_provider: LocalProvider | None=None, sources_provider: LocalProvider | None=None, bronze_revision: str | None=None, notes: str='') -> RunReceipt:
    """Create a validated RunReceipt recording core and per-subtree private provenance."""
    providers = [p for p in (local_provider, crawlers_provider, sources_provider) if p is not None]
    if not providers:
        compat_status = 'not_requested'
        pc_meta = (None, None, None)
        ps_meta = (None, None, None)
        local_version = None
        local_commit = None
    else:
        for provider in providers:
            verify_local_compatibility(provider, core_version=CORE_VERSION)
        compat_status = 'compatible'
        pc_meta, ps_meta, local_version, local_commit = _extract_subtree_metadata(local_provider=local_provider, crawlers_provider=crawlers_provider, sources_provider=sources_provider)
    dirty_names = []
    if pc_meta[2] is True:
        dirty_names.append(PRIVATE_CRAWLERS_SUBTREE)
    if ps_meta[2] is True:
        dirty_names.append(PRIVATE_SOURCES_SUBTREE)
    full_notes = notes
    if dirty_names:
        suffix = f'dirty_subtrees={dirty_names}'
        full_notes = f'{notes}; {suffix}' if notes else suffix
    receipt = RunReceipt(run_id=run_id, profile=profile, core_version=CORE_VERSION, core_commit=resolve_git_commit(core_repo_root), local_version=local_version, local_commit=local_commit, local_compat_status=compat_status, coverage_mode=coverage_mode, bronze_revision=bronze_revision, created_at_utc=datetime.now(timezone.utc).isoformat(), notes=full_notes, private_crawlers_version=pc_meta[0], private_crawlers_commit=pc_meta[1], private_crawlers_dirty=pc_meta[2], private_sources_version=ps_meta[0], private_sources_commit=ps_meta[1], private_sources_dirty=ps_meta[2])
    receipt.validate()
    return receipt

def load_local_provider(*, kinds=('crawlers',), core_version=CORE_VERSION, repo_root=None):
    if kinds != ('crawlers',):
        raise ValueError('Standalone crawler supports only the crawlers provider')
    return load_private_crawlers_provider(core_version=core_version, repo_root=repo_root)
