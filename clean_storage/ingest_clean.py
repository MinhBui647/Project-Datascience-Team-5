"""Fetch the newest clean/ folder from Hugging Face, check it and load it if it is new.

  python clean_storage/ingest_clean.py           # download and check only, no database
  python clean_storage/ingest_clean.py --load    # also load it (SKIPPED when nothing changed)

All files are downloaded from one pinned dataset revision, so they belong together.
"""
from __future__ import annotations

import argparse
import json
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

from publish_clean import Rejected, check_build, load

REPO = "Toibinguz/epl-premier-league-dataset"
HF = "https://huggingface.co"
MAX_BYTES = 200 * 1024 * 1024  # per file
FILES = ("matches.csv", "features.csv", "cleaning_log.csv", "qa_report.json", "source_manifest.json")


def fetch(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "clean-storage-ingest"})
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            data = response.read(MAX_BYTES + 1)
    except urllib.error.HTTPError as e:
        raise Rejected(f"HTTP {e.code} for {url}") from None
    except urllib.error.URLError as e:
        raise Rejected(f"cannot reach Hugging Face: {e.reason}") from None
    if len(data) > MAX_BYTES:
        raise Rejected(f"file larger than {MAX_BYTES} bytes: {url}")
    return data


def download(folder: Path) -> str:
    revision = json.loads(fetch(f"{HF}/api/datasets/{REPO}"))["sha"]
    for name in FILES:
        (folder / name).write_bytes(fetch(f"{HF}/datasets/{REPO}/resolve/{revision}/clean/{name}"))
    return revision


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--load", action="store_true", help="load into the database")
    args = parser.parse_args()
    try:
        with tempfile.TemporaryDirectory() as tmp:
            print(f"dataset revision: {download(Path(tmp))}")
            build = check_build([Path(tmp) / name for name in FILES if name.endswith(".csv")])
        for name, data in build["datasets"].items():
            print(f"  {name}: {len(data['body'])} rows")
        print(load(build) if args.load else "check only: nothing written to any database")
        return 0
    except Rejected as e:
        print(f"REJECTED: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
