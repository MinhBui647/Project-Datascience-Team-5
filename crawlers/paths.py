"""All standalone crawler locations; raw HF object prefixes stay unchanged."""
from __future__ import annotations
import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
@dataclass(frozen=True)
class RuntimePaths:
    root: Path
    data_dir: Path
    hf_bronze_dir: Path
    raw_dir: Path
    current_raw_dir: Path
    reference_dir: Path
    runs_dir: Path
    capture_work_dir: Path
    browser_profile_dir: Path
    def run_dir(self, run_id):
        return self.runs_dir / run_id

def get_paths(*, root=None, data_dir=None, reference_dir=None):
    root = Path(root).resolve() if root else ROOT
    data = Path(data_dir or os.environ.get('BET_DATA_DIR') or root / 'crawlers' / '.runtime').resolve()
    reference = Path(reference_dir or os.environ.get('BET_REFERENCE_DIR') or data / 'reference').resolve()
    hf = data / 'bronze' / 'huggingface'
    return RuntimePaths(root, data, hf, hf / 'raw_data', hf / '2026_2027_new', reference,
                        data / 'work' / 'runs', data / 'work' / 'capture', data / 'work' / 'browser_profiles')


def with_staging_dir(paths: RuntimePaths, staging_dir: Path) -> RuntimePaths:
    """Return a temporary staging ``RuntimePaths`` preserving reference, runs, and browser profiles."""
    staging = Path(staging_dir).resolve()
    hf = staging / 'bronze' / 'huggingface'
    return RuntimePaths(
        root=paths.root,
        data_dir=staging,
        hf_bronze_dir=hf,
        raw_dir=hf / 'raw_data',
        current_raw_dir=hf / '2026_2027_new',
        reference_dir=paths.reference_dir,
        runs_dir=paths.runs_dir,
        capture_work_dir=staging / 'work' / 'capture',
        browser_profile_dir=paths.browser_profile_dir,
    )

_PATHS = get_paths()
DATA_DIR = _PATHS.data_dir
RAW_DIR = _PATHS.raw_dir
CURRENT_RAW_DIR = _PATHS.current_raw_dir
BROWSER_PROFILE_DIR = _PATHS.browser_profile_dir
WHOSCORED_ARCHIVE_DIR = DATA_DIR / 'work' / 'whoscored_epl_26_27_archive'
WHOSCORED_PROFILE_DIR = BROWSER_PROFILE_DIR / 'whoscored'
WHOSCORED_POOL_DIR = BROWSER_PROFILE_DIR / 'whoscored_pool'
WHOSCORED_SEED_PROFILE = BROWSER_PROFILE_DIR / 'whoscored_seed'
WHOSCORED_DEFAULT_PORTS = (9333, 9334)
