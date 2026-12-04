"""Optional tool - check, with Raw Storage's own code (repository cloned at <project>/raw-storage), that every source file used by the integration pipeline is
(a) inside Raw Storage's raw scope, (b) byte-identical to completed snapshot #368 (HF revision 57d166f), or
(c) if added/changed later, parseable by Raw Storage's ingestion parser.

Usage:  python "Data integration and preprocessing/check_raw_storage.py"     (after run_prepare.py)
Output: data/clean/raw_storage_check.json
The PostgreSQL database itself is on Member 3's machine; this check needs only the public dataset."""
import hashlib
import json
import sys
import tempfile
from pathlib import Path

import requests

PROJECT = Path(__file__).resolve().parent.parent
RAW_STORAGE = PROJECT / "raw-storage" if (PROJECT / "raw-storage").is_dir() else PROJECT
OUT = PROJECT / "data" / "clean" / "raw_storage_check.json"
sys.path.insert(0, str(RAW_STORAGE))
from scripts.incremental.check_raw_updates import in_raw_scope            # noqa: E402
from scripts.discovery.hf_manifest_v2 import detect_format, source_from_path, season_from_path  # noqa: E402
from scripts.raw_parser import iter_parse_events                          # noqa: E402

REPO = "Toibinguz/epl-premier-league-dataset"
API = f"https://huggingface.co/api/datasets/{REPO}"
# the dataset is private since 03/12/2026: same token rule as upload.py (HF_TOKEN, else access_token_hf.txt, gitignored)
_TOKEN_FILE = Path(__file__).resolve().parents[1] / "access_token_hf.txt"
_TOKEN = __import__("os").environ.get("HF_TOKEN") or (_TOKEN_FILE.read_text(encoding="utf-8").strip()
                                                     if _TOKEN_FILE.exists() else None)
HEADERS = {"Authorization": f"Bearer {_TOKEN}"} if _TOKEN else {}
SNAP_368 = "57d166f42099a561483f5d96aa0b4e93207fac6d"   # raw-storage README: snapshot #368 completed


def tree(rev):
    files = {}
    for folder in ("raw_data", "2026_2027_new"):
        url = f"{API}/tree/{rev}/{folder}?recursive=true"
        while url:
            r = requests.get(url, headers=HEADERS, timeout=60)
            r.raise_for_status()
            files.update({e["path"]: e for e in r.json() if e["type"] == "file"})
            url = r.links.get("next", {}).get("url")
    return files


def same(entry, data):
    lfs = entry.get("lfs") or {}
    if lfs:
        return lfs["oid"] == hashlib.sha256(data).hexdigest()
    return entry["oid"] == hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


man = json.loads((PROJECT / "data/clean/source_manifest.json").read_text(encoding="utf-8"))
rev = man["hf_revision"]
t368 = tree(SNAP_368)
rows = []
for kind in ("historical_raw_data", "crawler_files"):
    for e in man[kind]:
        path = e["relative_path"]
        data = requests.get(f"https://huggingface.co/datasets/{REPO}/resolve/{rev}/{path}", headers=HEADERS, timeout=180).content
        assert hashlib.sha256(data).hexdigest() == e["content_sha256"] or kind == "historical_raw_data" and "understat" in path, path
        row = {"path": path, "kind": kind, "in_raw_scope": in_raw_scope(path), "format": detect_format(path),
               "source": source_from_path(path), "season_hint": season_from_path(path),
               "in_snapshot_368": path in t368 and same(t368[path], data)}
        if not row["in_snapshot_368"]:  # added or changed after #368 -> must be ingestible by the next snapshot
            with tempfile.TemporaryDirectory() as d:
                p = Path(d) / Path(path).name
                p.write_bytes(data)
                n = sum(1 for ev in iter_parse_events(p, row["format"]) if hasattr(ev, "raw_data"))
            row["parsed_records"] = n
        rows.append(row)

OUT.write_text(json.dumps({"pipeline_revision": rev, "snapshot_368_revision": SNAP_368, "files": rows},
                          ensure_ascii=False, indent=1), encoding="utf-8")
print(f"files checked: {len(rows)}")
print(f"outside raw scope: {[r['path'] for r in rows if not r['in_raw_scope']]}")
in368 = [r for r in rows if r["in_snapshot_368"]]
later = [r for r in rows if not r["in_snapshot_368"]]
print(f"byte-identical to completed snapshot #368: {len(in368)} "
      f"(historical {sum(r['kind'] == 'historical_raw_data' for r in in368)}, crawler {sum(r['kind'] == 'crawler_files' for r in in368)})")
print(f"added/changed after #368: {len(later)}; parsed OK by raw_parser: {sum('parsed_records' in r for r in later)}, "
      f"records: {sum(r.get('parsed_records', 0) for r in later)}")
for r in later:
    if not r["path"].startswith("2026_2027_new/matches/"):
        print("  ", r["path"], r["format"], r["source"], r["season_hint"], r.get("parsed_records"))
