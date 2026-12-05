"""Version constants and commit provenance helpers for core/local contracts."""

from __future__ import annotations

import subprocess
from pathlib import Path

CORE_PACKAGE_NAME = "epl-crawlers"
CORE_VERSION = "0.1.0"
CONTRACT_SCHEMA_VERSION = "1.0.0"


def resolve_git_commit(repo_root: Path | None) -> str:
    """Return full HEAD commit hash for ``repo_root`` or ``'unknown'`` when unavailable."""
    if repo_root is None or not Path(repo_root).exists():
        return "unknown"
    try:
        res = subprocess.run(
            ["git", "-C", str(repo_root), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        out = res.stdout.strip()
        return out if res.returncode == 0 and out else "unknown"
    except Exception:
        return "unknown"


def resolve_detached_git_state(git_dir: Path | None, work_tree: Path | None) -> tuple[str, bool | None]:
    """Return ``(commit_sha, dirty)`` strictly from a detached ``--git-dir``.

    Never falls back to parent/public ``.git`` discovery: if ``git_dir`` lacks
    a ``HEAD`` file or ``work_tree`` is absent, returns ``('unknown', None)``.
    """
    if git_dir is None or work_tree is None:
        return "unknown", None
    gdir = Path(git_dir)
    wtree = Path(work_tree)
    if not (gdir / "HEAD").is_file() or not wtree.exists():
        return "unknown", None
    try:
        head_res = subprocess.run(
            ["git", "--git-dir", str(gdir), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        commit = head_res.stdout.strip() if head_res.returncode == 0 and head_res.stdout.strip() else "unknown"
        if commit == "unknown":
            return "unknown", None
        status_res = subprocess.run(
            ["git", "--git-dir", str(gdir), "--work-tree", str(wtree), "status", "--porcelain=v1", "--untracked-files=all"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        dirty = bool(status_res.stdout.strip()) if status_res.returncode == 0 else None
        return commit, dirty
    except Exception:
        return "unknown", None
