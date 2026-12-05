"""Configuration for the standalone historical raw crawler and optional raw_data HF sync."""

from __future__ import annotations

import os
from pathlib import Path

from crawlers.paths import DATA_DIR, RAW_DIR, ROOT, get_paths

_PATHS = get_paths()
HISTORY_RAW_DIR = RAW_DIR
HISTORY_REFERENCE_DIR = _PATHS.reference_dir
HISTORY_WORK_DIR = DATA_DIR / "work" / "history"
HISTORY_DONE_MARKER = HISTORY_WORK_DIR / "history_once_completed.json"
HISTORY_LOG_FILE = HISTORY_WORK_DIR / "history_crawl.log"

DEFAULT_HF_REPO_ID = os.environ.get("HF_REPO_ID", "Toibinguz/epl-premier-league-dataset")
TOKEN_FALLBACK = ROOT / ".local" / "access_token_hf.txt"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/csv, text/html, */*",
}

# 7 canonical historical sources matching raw_data/:
LEGACY_SOURCE_STATUS = {
    "football_data": "ACTIVE (2000/01..2025/26 E0.csv -> raw_data/football_data_co_uk/)",
    "understat": "DEAD (main API returns HTML bot-challenge; vaastav mirror 2021..2024 still open -> raw_data/understat/)",
    "sofascore": "DEAD_HTTP / PRIVATE_BROWSER_ONLY (401 x-mas HMAC; static history skips browser -> raw_data/sofascore/)",
    "fpl_api": "ACTIVE (vaastav/Fantasy-Premier-League historical CSVs 2016/17..2025/26 -> raw_data/fpl_api/)",
    "open_meteo": "ACTIVE (2021..2026 stadium hourly archive -> raw_data/open_meteo/stadiums/)",
    "transfermarkt": "FROZEN (~06/2026 R2 open dump 9 .csv.gz files; live site CAPTCHA -> raw_data/transfermarkt/)",
    "fbref": "DEAD / EXTERNAL_MIRROR (Cloudflare/429 blocks HTTP; static worldfootballR/soccerdata archive on HF -> raw_data/fbref/)",
}

DEFAULT_STADIUM_COORDS: dict[str, tuple[float, float]] = {
    "Emirates Stadium": (51.5549, -0.1084),
    "Villa Park": (52.5091, -1.8848),
    "Vitality Stadium": (50.7352, -1.8383),
    "Gtech Community Stadium": (51.4908, -0.2887),
    "AMEX Stadium": (50.8616, -0.0837),
    "Turf Moor": (53.7890, -2.2302),
    "Stamford Bridge": (51.4816, -0.1909),
    "Selhurst Park": (51.3983, -0.0855),
    "Goodison Park": (53.4389, -2.9664),
    "Craven Cottage": (51.4749, -0.2217),
    "Portman Road": (52.0553, 1.1448),
    "Elland Road": (53.7778, -1.5722),
    "King Power Stadium": (52.6203, -1.1422),
    "Anfield": (53.4308, -2.9608),
    "Kenilworth Road": (51.8841, -0.4316),
    "Etihad Stadium": (53.4831, -2.2004),
    "Old Trafford": (53.4631, -2.2913),
    "St James' Park": (54.9756, -1.6217),
    "Carrow Road": (52.6221, 1.3090),
    "The City Ground": (52.9400, -1.1328),
    "Bramall Lane": (53.3703, -1.4709),
    "St Mary's Stadium": (50.9058, -1.3911),
    "Stadium of Light": (54.9144, -1.3883),
    "Tottenham Hotspur Stadium": (51.6042, -0.0662),
    "Vicarage Road": (51.6498, -0.4015),
    "London Stadium": (51.5387, -0.0166),
    "Molineux Stadium": (52.5902, -2.1304),
    "CBS Arena": (52.4481, -1.4955),
    "MKM Stadium": (53.7461, -0.3678),
}


def resolve_hf_token(explicit_token: str | None = None) -> str | None:
    """Resolve Hugging Face token from explicit arg -> env vars -> local token file."""
    if explicit_token and explicit_token.strip():
        return explicit_token.strip()
    env_tok = os.environ.get("HF_TOKEN") or os.environ.get("HUGGINGFACE_HUB_TOKEN")
    if env_tok and env_tok.strip():
        return env_tok.strip()
    if TOKEN_FALLBACK.is_file():
        txt = TOKEN_FALLBACK.read_text(encoding="utf-8", errors="ignore").strip()
        if txt:
            return txt.splitlines()[0].strip()
    return None
