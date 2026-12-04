"""Backend configuration & REPO_ROOT resolution for KHDL Team 5 Dashboard."""
from __future__ import annotations

import os
import sys
from pathlib import Path

# Resolve repo root: dashboard/backend/app/core/config.py -> parents[4]
REPO_ROOT = Path(__file__).resolve().parents[4]
DATA_ROOT = Path(os.getenv("EPL_DATA_ROOT", str(REPO_ROOT))).resolve()

if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))
if str(DATA_ROOT) not in sys.path:
    sys.path.append(str(DATA_ROOT))

CLEAN_DIR = DATA_ROOT / "clean"
MODELING_DIR = CLEAN_DIR / "modeling_outputs"
LINK_DIR = DATA_ROOT / "link_analysis" / "results"
READINESS_DIR = DATA_ROOT / "Readiness" / "reports"
SYSTEM_DIR = DATA_ROOT / "Training_ML_Hethong"
SYSTEM_OUTPUTS_DIR = SYSTEM_DIR / "outputs"
SYSTEM_MODELS_DIR = SYSTEM_DIR / "models"


def get_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if raw:
        return [o.strip() for o in raw.split(",") if o.strip()]
    return [
        "http://localhost:3005",
        "http://127.0.0.1:3005",
    ]
