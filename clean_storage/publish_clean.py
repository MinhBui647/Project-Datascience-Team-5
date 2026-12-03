"""Publish cleaned tabular files into schema "clean". Any file names, any columns.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import math
import os
import re
import sys
from datetime import date, datetime, time, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_SQL = ROOT / "sql" / "clean_schema_v3.sql"
FORMATS = (".csv", ".parquet", ".jsonl")

csv.field_size_limit(10_000_000)


class Rejected(Exception):
    """Nothing must be published."""


# ---------------------------------------------------------------- reading files

def cell(value) -> str:
    """Text form of one Parquet / JSON value. Missing is the empty string."""
    if value is None or (isinstance(value, float) and math.isnan(value)):
        return ""
    if isinstance(value, datetime):
        return value.date().isoformat() if value.time() == time(0) else value.isoformat(sep=" ")
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False)
    return str(value)


def read_table(path: Path) -> tuple[list[str], list[list[str]]]:
    suffix = path.suffix.lower()
    if suffix == ".csv":
        with open(path, encoding="utf-8-sig", newline="") as f:
            rows = list(csv.reader(f))
        if not rows:
            raise Rejected(f"{path.name} is empty")
        header, body = rows[0], rows[1:]
        if any(len(r) != len(header) for r in body):
            raise Rejected(f"{path.name}: some rows do not have {len(header)} fields")
    elif suffix == ".jsonl":
        with open(path, encoding="utf-8-sig") as f:
            records = [json.loads(line) for line in f if line.strip()]
        if not records or not all(isinstance(r, dict) for r in records):
            raise Rejected(f"{path.name}: needs one JSON object per line")
        header = list(dict.fromkeys(k for r in records for k in r))
        body = [[cell(r.get(k)) for k in header] for r in records]
    elif suffix == ".parquet":
        try:
            import pyarrow.parquet as parquet
        except ImportError:
            raise Rejected("reading Parquet needs pyarrow: pip install pyarrow") from None
        data = parquet.read_table(path)
        header = data.column_names
        body = [[cell(v) for v in row] for row in zip(*(column.to_pylist() for column in data.columns))]
    else:
        raise Rejected(f"{path.name}: supported formats are {', '.join(FORMATS)}")
    if "" in header or len(set(header)) != len(header):
        raise Rejected(f"{path.name}: unnamed or repeated column (export with index=False)")
    return header, body


def column_type(values) -> str:
    """Informative type of a column, used to warn consumers when it changes."""
    found = [v for v in values if v != ""]
    if not found:
        return "empty"
    if all(v in ("True", "False", "true", "false") for v in found):
        return "boolean"
    if all(re.fullmatch(r"[+-]?\d+", v) for v in found):
        return "integer"
    try:
        for v in found:
            float(v)
        return "number"
    except ValueError:
        pass
    return "date" if all(re.fullmatch(r"\d{4}-\d{2}-\d{2}", v) for v in found) else "text"


def csv_bytes(header: list[str], rows) -> bytes:
    buffer = io.StringIO(newline="")
    writer = csv.writer(buffer)  # CRLF and minimal quoting, like the files of the team pipeline
    writer.writerow(header)
    writer.writerows(["" if v is None else v for v in row] for row in rows)
    return buffer.getvalue().encode("utf-8")


def content_hash(header: list[str], rows) -> str:
    return hashlib.sha256(csv_bytes(header, rows)).hexdigest()


# ---------------------------------------------------------------- checks

def find_files(inputs: list[Path]) -> list[Path]:
    files = []
    for item in inputs:
        if item.is_dir():
            files += sorted(f for f in item.iterdir() if f.is_file() and f.suffix.lower() in FORMATS)
        elif item.is_file():
            files.append(item)
        else:
            raise Rejected(f"not found: {item}")
    if not files:
        raise Rejected(f"no {', '.join(FORMATS)} file to publish")
    return files


def load_json(files: list[Path], name: str):
    """The JSON file of that name lying next to the data files, if any."""
    found = sorted({(f.parent / name).resolve() for f in files if (f.parent / name).is_file()})
    if len(found) > 1:
        raise Rejected(f"several {name} found, publish one folder at a time")
    return json.loads(found[0].read_text(encoding="utf-8-sig")) if found else None


def check_build(inputs: list[Path], keys: list[str] = (), qa_path: Path | None = None,
                raw_snapshot: int | None = None, note: str | None = None) -> dict:
    """Every step that does not need the database."""
    files, warnings = find_files(inputs), []

    if qa_path and not qa_path.is_file():
        raise Rejected(f"QA report not found: {qa_path}")
    qa = json.loads(qa_path.read_text(encoding="utf-8-sig")) if qa_path else load_json(files, "qa_report.json")
    if qa is None:
        warnings.append("no qa_report.json: published without a quality report")
    elif not isinstance(qa, dict) or "failed" not in qa:
        warnings.append("QA report has no 'failed' field: stored but not checked")
    elif qa["failed"] or qa.get("passed") != qa.get("checks"):
        raise Rejected(f"QA not passed: {qa.get('passed')}/{qa.get('checks')}, failed={qa['failed']}")

    declared = {}
    for item in keys:
        name, _, columns = item.partition("=")
        if not columns:
            raise Rejected(f"--key must look like dataset=column or dataset=column1,column2: {item}")
        declared[name] = columns.split(",")

    datasets = {}
    for path in files:
        name = path.stem.lower()
        if not re.fullmatch(r"[a-z0-9_]+", name):
            raise Rejected(f"{path.name}: the file name may only use letters, digits and _")
        if name in datasets:
            raise Rejected(f"two files give the dataset name {name}")
        header, body = read_table(path)
        if not body:
            warnings.append(f"{name}: has no rows")
        key = declared.get(name)
        if key:
            missing = [c for c in key if c not in header]
            if missing:
                raise Rejected(f"{name}: key columns missing: {missing}")
            positions = [header.index(c) for c in key]
            values = [tuple(row[i] for i in positions) for row in body]
            if any("" in v for v in values) or len(set(values)) != len(values):
                raise Rejected(f"{name}: key {key} has empty or duplicated values")
        datasets[name] = {
            "file": path.name,
            "header": header,
            "body": body,
            "columns": [{"name": c, "type": column_type(row[i] for row in body)}
                        for i, c in enumerate(header)],
            "key": key,
            "sha": content_hash(header, body),
        }
    unknown = sorted(set(declared) - set(datasets))
    if unknown:
        raise Rejected(f"--key names datasets that are not being published: {unknown}")

    return {"datasets": datasets, "qa": qa, "manifest": load_json(files, "source_manifest.json"),
            "raw_snapshot_id": raw_snapshot, "note": note, "warnings": warnings}


def differences(name: str, old_columns: list[dict], old_rows: int, new: dict) -> list[str]:
    """What consumers of this dataset should know about."""
    before = {c["name"]: c["type"] for c in old_columns}
    after = {c["name"]: c["type"] for c in new["columns"]}
    found = []
    if added := [c for c in after if c not in before]:
        found.append(f"{name}: columns added: {added}")
    if removed := [c for c in before if c not in after]:
        found.append(f"{name}: columns removed: {removed}")
    if changed := [f"{c} {before[c]}->{after[c]}" for c in after if c in before and before[c] != after[c]]:
        found.append(f"{name}: column types changed: {changed}")
    if len(new["body"]) < old_rows:
        found.append(f"{name}: rows dropped from {old_rows} to {len(new['body'])}")
    return found


# ---------------------------------------------------------------- database

def database_url() -> str:
    url = os.environ.get("CLEAN_DATABASE_URL", "")
    env = ROOT / ".env"
    if not url and env.is_file():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            if line.startswith("CLEAN_DATABASE_URL="):
                url = line.split("=", 1)[1].strip()
    if not url:
        raise Rejected("CLEAN_DATABASE_URL is not set")
    return url


def connect():
    import psycopg
    conn = psycopg.connect(database_url())
    print(f"database: {conn.info.dbname} on {conn.info.host}:{conn.info.port} as {conn.info.user}")
    return conn


def store_dataset(cur, build_id: str, name: str, data: dict) -> None:
    cur.execute(
        """INSERT INTO clean.datasets (build_id, dataset, source_file, column_list, key_columns,
               row_count, content_sha256) VALUES (%s, %s, %s, %s::jsonb, %s::jsonb, %s, %s)""",
        (build_id, name, data["file"], json.dumps(data["columns"], ensure_ascii=False),
         json.dumps(data["key"]) if data["key"] else None, len(data["body"]), data["sha"]))
    with cur.copy("COPY clean.records (build_id, dataset, row_no, data) FROM STDIN") as copy:
        for number, row in enumerate(data["body"], 1):
            record = {c: v or None for c, v in zip(data["header"], row)}
            copy.write_row([build_id, name, number, json.dumps(record, ensure_ascii=False)])
    cur.execute("SELECT count(*) FROM clean.records WHERE build_id = %s AND dataset = %s", (build_id, name))
    found = cur.fetchone()[0]
    if found != len(data["body"]):
        raise Rejected(f"{name}: {found} rows stored, {len(data['body'])} expected")


def load(build: dict) -> str:
    """Store the changed datasets in one transaction: they appear completely or not at all."""
    with connect() as conn, conn.cursor() as cur:  # commits on success, rolls back on error
        changed = {}
        for name, data in build["datasets"].items():
            cur.execute("""SELECT build_id, content_sha256, column_list, row_count
                           FROM clean.latest_datasets WHERE dataset = %s""", (name,))
            previous = cur.fetchone()
            if previous and previous[1] == data["sha"]:
                print(f"unchanged: {name} (build {previous[0]})")
                continue
            if previous:
                for warning in differences(name, previous[2], previous[3], data):
                    print(f"WARNING: {warning}")
            changed[name] = data
        if not changed:
            return "SKIPPED: nothing changed"

        digest = hashlib.sha256("".join(n + d["sha"] for n, d in sorted(changed.items())).encode())
        build_id = f"{datetime.now(timezone.utc):%Y%m%dT%H%M%S}_{digest.hexdigest()[:6]}"
        cur.execute(
            """INSERT INTO clean.builds (build_id, note, raw_snapshot_id, qa_report, source_manifest)
               VALUES (%s, %s, %s, %s::jsonb, %s::jsonb)""",
            (build_id, build["note"], build["raw_snapshot_id"],
             *(None if v is None else json.dumps(v, ensure_ascii=False)
               for v in (build["qa"], build["manifest"]))))
        for name, data in changed.items():
            store_dataset(cur, build_id, name, data)
    return f"LOADED: build {build_id} ({', '.join(changed)})"


def set_published(build_id: str, published: bool) -> str:
    with connect() as conn, conn.cursor() as cur:
        cur.execute("UPDATE clean.builds SET is_published = %s WHERE build_id = %s", (published, build_id))
        if cur.rowcount != 1:
            raise Rejected(f"no such build: {build_id}")
        cur.execute("""SELECT d.dataset, l.build_id FROM clean.datasets d
                       LEFT JOIN clean.latest_datasets l ON l.dataset = d.dataset
                       WHERE d.build_id = %s ORDER BY d.dataset""", (build_id,))
        seen = [f"  {name}: readers now see {current or 'nothing'}" for name, current in cur.fetchall()]
    return "\n".join([f"{'RESTORED' if published else 'WITHDRAWN'}: {build_id}", *seen])


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("files", type=Path, nargs="*", help="files or folders to publish")
    parser.add_argument("--key", action="append", default=[], help="dataset=column[,column] that must be unique")
    parser.add_argument("--note", help="short description of this publish")
    parser.add_argument("--raw-snapshot", type=int, help="raw storage snapshot_id used as input")
    parser.add_argument("--qa", type=Path, help="QA report, if not qa_report.json next to the files")
    parser.add_argument("--check", action="store_true", help="check only, do not touch the database")
    parser.add_argument("--init", action="store_true", help="create schema, tables and views")
    parser.add_argument("--withdraw", metavar="BUILD_ID")
    parser.add_argument("--restore", metavar="BUILD_ID")
    args = parser.parse_args()
    if sum(map(bool, (args.files, args.init, args.withdraw, args.restore))) != 1:
        parser.error("give files to publish, or one of --init, --withdraw, --restore")
    try:
        if args.init:
            with connect() as conn:
                conn.execute(SCHEMA_SQL.read_text(encoding="utf-8"))
            print("schema ready")
        elif args.withdraw or args.restore:
            print(set_published(args.withdraw or args.restore, bool(args.restore)))
        else:
            build = check_build(args.files, args.key, args.qa, args.raw_snapshot, args.note)
            for warning in build["warnings"]:
                print(f"WARNING: {warning}")
            for name, data in build["datasets"].items():
                print(f"  {name:20}: {len(data['body'])} rows x {len(data['header'])} columns")
            print("check only: nothing written to any database" if args.check else load(build))
        return 0
    except (Rejected, json.JSONDecodeError, UnicodeDecodeError) as e:
        print(f"REJECTED: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
