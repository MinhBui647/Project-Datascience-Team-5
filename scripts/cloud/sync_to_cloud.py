#!/usr/bin/env python3
"""One-way incremental sync: local PostgreSQL `raw` schema -> CockroachDB read-only replica.

Design
  * Source (local PostgreSQL) is only ever READ, inside ONE repeatable-read snapshot, so every
    table is copied from the same consistent moment.
  * If an ingest is in progress locally (any raw.snapshot_runs row with status 'in_progress')
    the run is SKIPPED; the next scheduled run catches up. Nothing partial is copied.
  * Small tables (sources, snapshots, files, observations, members, logs) hold rows that are
    updated after insertion, so they are UPSERTED; unchanged rows are not rewritten.
  * raw_records is append-only: only the newest id-range chunks are compared/copied
    (--lookback-chunks); a partially loaded chunk is deleted and reloaded. --full checks all.
  * Never deletes rows that exist only in the target (it reports them instead).
  * Cheap polling: a fingerprint of the local source is compared with the one saved after the
    last successful sync (reports/cloud_sync/state.json). If nothing changed the run ends in
    about a second WITHOUT connecting to the cloud (SKIPPED_NO_CHANGES). --force bypasses it.
  * No credentials are ever printed or written to the status file.

Exit codes: 0 ok / skipped / disabled, 1 verification mismatch, 2 cloud unreachable or auth
failed, 3 unexpected error. The scheduler wrapper must not let these affect the ingest task.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import sys
import time
from pathlib import Path

import psycopg
from dotenv import dotenv_values
from psycopg.conninfo import conninfo_to_dict
from psycopg.types.json import Jsonb

JSONB_OID = 3802
SMALL_TABLES = [  # FK order
    ("raw_sources", "source_id"),
    ("snapshot_runs", "snapshot_id"),
    ("raw_files", "file_id"),
    ("file_observations", "observation_id"),
    ("archive_members", "member_id"),
]
LOG_TABLE = ("ingestion_logs", "log_id")


class Skip(Exception):
    """Run intentionally not performed (reason in args[0])."""


def scalar(conn, sql, params=()):
    with conn.cursor() as cur:
        cur.execute(sql, params)
        return cur.fetchone()[0]


def connect_source(env_file: Path) -> psycopg.Connection:
    cfg = dotenv_values(env_file, encoding="utf-8-sig")
    conn = psycopg.connect(
        host=cfg["DB_HOST"], port=int(cfg["DB_PORT"]), dbname="epl_raw_storage_v2",
        user=cfg["DB_USER"], password=cfg["DB_PASSWORD"], connect_timeout=15,
        options="-c default_transaction_read_only=on -c statement_timeout=0",
        application_name="epl_cloud_sync_source_ro",
    )
    conn.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
    conn.read_only = True
    conn.autocommit = False
    return conn


def connect_target(url: str) -> psycopg.Connection:
    conn = psycopg.connect(url, autocommit=True, connect_timeout=20, application_name="epl_cloud_sync_target")
    if scalar(conn, "select current_database()") != "epl_raw_storage_v2":
        raise SystemExit("target database is not epl_raw_storage_v2")
    return conn


def source_fingerprint(src, max_id: int | None) -> str:
    """Hash of everything the sync would copy; changes whenever any source row changes."""
    h = hashlib.sha256(f"v1|cap={max_id}".encode())
    for table, pk in SMALL_TABLES + [LOG_TABLE]:
        digest = scalar(src, f"select md5(coalesce(string_agg(t::text, '|' order by t.{pk}), '')) "
                             f"from raw.{table} t")
        h.update(f"|{table}={digest}".encode())
    cond = "" if max_id is None else f" where record_id <= {int(max_id)}"
    with src.cursor() as cur:
        cur.execute(f"select count(*), coalesce(max(record_id), 0) from raw.raw_records{cond}")
        count, top = cur.fetchone()
    h.update(f"|raw_records={count}:{top}".encode())
    return h.hexdigest()


def state_path(root: Path) -> Path:
    return root / "reports" / "cloud_sync" / "state.json"


def load_state(root: Path) -> dict:
    try:
        return json.loads(state_path(root).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save_state(root: Path, fingerprint: str, host: str) -> None:
    path = state_path(root)
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"fingerprint": fingerprint, "target_host": host,
                                    "synced_at": dt.datetime.now(dt.timezone.utc).isoformat()}, indent=2),
                        encoding="utf-8")
    except OSError:
        pass


def upsert_table(src, dst, table: str, pk: str, batch: int = 2000) -> int:
    fq = f"raw.{table}"
    with src.cursor() as sc:
        sc.execute(f"select * from {fq} order by {pk}")
        cols = [d.name for d in sc.description]
        jsonb_cols = {i for i, d in enumerate(sc.description) if d.type_code == JSONB_OID}
        rows = sc.fetchall()
    non_pk = [c for c in cols if c != pk]
    tgt = ", ".join(f"{fq}.{c}" for c in non_pk) or pk
    exc = ", ".join(f"excluded.{c}" for c in non_pk) or pk
    sql = (f"insert into {fq} ({', '.join(cols)}) values ({', '.join(['%s'] * len(cols))}) "
           f"on conflict ({pk}) do update set {', '.join(f'{c} = excluded.{c}' for c in non_pk)} "
           f"where ({tgt}) is distinct from ({exc})") if non_pk else (
        f"insert into {fq} ({', '.join(cols)}) values ({', '.join(['%s'] * len(cols))}) on conflict do nothing")
    for i in range(0, len(rows), batch):
        data = [tuple(Jsonb(v) if (j in jsonb_cols and v is not None) else v for j, v in enumerate(r))
                for r in rows[i:i + batch]]
        with dst.cursor() as dc:
            dc.executemany(sql, data)
    return len(rows)


def copy_records(src, dst, lo: int, hi: int) -> None:
    with src.cursor() as sc, dst.cursor() as dc:
        sc.execute("select * from raw.raw_records where false")
        cols = ", ".join(d.name for d in sc.description)
        q = (f"select {cols} from raw.raw_records where record_id between {int(lo)} and {int(hi)} "
             "order by record_id")
        with sc.copy(f"COPY ({q}) TO STDOUT (FORMAT csv)") as out:
            with dc.copy(f"COPY raw.raw_records ({cols}) FROM STDIN (FORMAT csv)") as inp:
                for block in out:
                    inp.write(block)


def sync_records(src, dst, chunk: int, lookback: int, full: bool, max_id: int | None, log) -> dict:
    lo = scalar(src, "select min(record_id) from raw.raw_records")
    hi = scalar(src, "select max(record_id) from raw.raw_records")
    if lo is None:
        return {"rows_source": 0, "chunks_loaded": 0, "chunks_checked": 0, "rows_copied": 0, "range": None}
    if max_id is not None:
        hi = min(hi, max_id)
    dst_max = scalar(dst, "select coalesce(max(record_id), 0) from raw.raw_records")
    start = lo if full else max(lo, dst_max - lookback * chunk)
    a = lo + ((start - lo) // chunk) * chunk
    loaded = checked = copied = 0
    while a <= hi:
        b = min(a + chunk - 1, hi)
        q = "select count(*), coalesce(sum(record_id), 0) from raw.raw_records where record_id between %s and %s"
        with src.cursor() as c1, dst.cursor() as c2:
            c1.execute(q, (a, b)); c2.execute(q, (a, b))
            s, t = c1.fetchone(), c2.fetchone()
        checked += 1
        if s != t:
            if t[0]:
                with dst.cursor() as c:
                    c.execute("delete from raw.raw_records where record_id between %s and %s", (a, b))
            copy_records(src, dst, a, b)
            loaded += 1
            copied += s[0]
            log(f"  chunk {a}-{b}: copied {s[0]} rows")
        a = b + 1
    return {"rows_source": scalar(src, "select count(*) from raw.raw_records where record_id <= %s", (hi,)),
            "chunks_loaded": loaded, "chunks_checked": checked, "rows_copied": copied,
            "range": [lo, hi]}


def verify(src, dst, records_range, lookback_window, log) -> list[str]:
    problems = []
    for table, pk in SMALL_TABLES + [LOG_TABLE]:
        q = f"select count(*), coalesce(sum({pk}), 0) from raw.{table}"
        with src.cursor() as a, dst.cursor() as b:
            a.execute(q); b.execute(q)
            ra, rb = a.fetchone(), b.fetchone()
        if ra != rb:
            problems.append(f"{table}: source={ra} target={rb}")
        log(f"  {'OK ' if ra == rb else 'BAD'} {table}: {ra[0]} rows")
    if records_range:
        lo, hi = lookback_window or records_range
        q = ("select count(*), coalesce(sum(record_id), 0), coalesce(sum(file_id), 0) "
             "from raw.raw_records where record_id between %s and %s")
        with src.cursor() as a, dst.cursor() as b:
            a.execute(q, (lo, hi)); b.execute(q, (lo, hi))
            ra, rb = a.fetchone(), b.fetchone()
        if ra != rb:
            problems.append(f"raw_records ids {lo}-{hi}: source={ra} target={rb}")
        log(f"  {'OK ' if ra == rb else 'BAD'} raw_records ids {lo}-{hi}: {ra[0]} rows")
        extra = scalar(dst, "select count(*) from raw.raw_records where record_id > %s", (records_range[1],))
        if extra:
            log(f"  NOTE target has {extra} raw_records rows above the source range (not deleted)")
    return problems


def write_status(root: Path, status: dict) -> None:
    folder = root / "reports" / "cloud_sync"
    try:
        folder.mkdir(parents=True, exist_ok=True)
        text = json.dumps(status, indent=2, default=str)
        (folder / "latest.json").write_text(text, encoding="utf-8")
        if status.get("outcome") == "OK":
            (folder / "last_success.json").write_text(text, encoding="utf-8")
        if not str(status.get("outcome", "")).startswith("SKIPPED_"):  # polling skips stay quiet
            stamp = status["started_at"].replace(":", "").replace("-", "")[:15]
            (folder / f"{stamp}.json").write_text(text, encoding="utf-8")
    except OSError:
        pass


def main() -> int:
    default_root = Path(__file__).resolve().parents[2] if (Path(__file__).resolve().parents[2] / ".env").exists() else Path.cwd()
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--root", type=Path, default=default_root, help="repo root (holds .env and reports/)")
    p.add_argument("--source-env", type=Path)
    p.add_argument("--target-env-file", type=Path, help="file with CLOUD_DATABASE_URL (default <root>/.env.cloud)")
    p.add_argument("--chunk", type=int, default=100_000)
    p.add_argument("--lookback-chunks", type=int, default=5)
    p.add_argument("--full", action="store_true", help="compare every raw_records chunk (slow, run before a demo)")
    p.add_argument("--force", action="store_true", help="sync even if the source fingerprint is unchanged")
    p.add_argument("--dry-run", action="store_true", help="report only; write nothing to the target")
    p.add_argument("--max-record-id", type=int, help="testing: ignore source rows above this id")
    p.add_argument("--assume-ingest-running", action="store_true", help="testing: pretend an ingest is running")
    a = p.parse_args()

    lines: list[str] = []

    def log(msg: str) -> None:
        print(msg, flush=True)
        lines.append(msg)

    started = dt.datetime.now(dt.timezone.utc)
    status = {"started_at": started.isoformat(), "outcome": "ERROR", "dry_run": a.dry_run}
    t0 = time.time()
    code = 3
    src = dst = None
    try:
        if os.environ.get("EPL_CLOUD_SYNC_DISABLED") == "1" or (a.root / ".cloud_sync_disabled").exists():
            raise Skip("DISABLED")
        env_file = a.target_env_file or (a.root / ".env.cloud")
        url = os.environ.get("CLOUD_DATABASE_URL") or (
            dotenv_values(env_file, encoding="utf-8-sig").get("CLOUD_DATABASE_URL") if env_file.exists() else None)
        if not url:
            raise Skip("NO_CLOUD_CONFIG")
        log(f"cloud sync started {started.isoformat()}")

        src = connect_source(a.source_env or (a.root / ".env"))
        running = scalar(src, "select count(*) from raw.snapshot_runs where status = 'in_progress'")
        if a.assume_ingest_running or running:
            raise Skip("INGEST_IN_PROGRESS")

        fingerprint = source_fingerprint(src, a.max_record_id)
        target_host = conninfo_to_dict(url).get("host", "")
        status["source_fingerprint"] = fingerprint[:16]
        state = load_state(a.root)
        if (not (a.force or a.full or a.dry_run) and state.get("fingerprint") == fingerprint
                and state.get("target_host") == target_host):
            raise Skip("NO_CHANGES")

        try:
            dst = connect_target(url)
        except psycopg.OperationalError as exc:
            text = str(exc)
            status["outcome"] = "CLOUD_AUTH_FAILED" if "password authentication failed" in text else "CLOUD_UNREACHABLE"
            status["detail"] = text.strip().splitlines()[0][:200] if text.strip() else ""
            log(f"cloud connection failed: {status['outcome']}")
            code = 2
            return code

        status["target_host"] = dst.info.host
        status["source_snapshot_count"] = scalar(src, "select count(*) from raw.snapshot_runs")
        if a.dry_run:
            dst_max = scalar(dst, "select coalesce(max(record_id), 0) from raw.raw_records")
            src_max = scalar(src, "select max(record_id) from raw.raw_records")
            log(f"dry run: raw_records source max id {src_max}, target max id {dst_max}")
            status.update(outcome="DRY_RUN", source_max_id=src_max, target_max_id=dst_max)
            return 0

        log("upsert small tables")
        for table, pk in SMALL_TABLES:
            n = upsert_table(src, dst, table, pk)
            log(f"  {table}: {n} rows checked")
        log("raw_records")
        rec = sync_records(src, dst, a.chunk, a.lookback_chunks, a.full, a.max_record_id, log)
        log(f"  checked {rec['chunks_checked']} chunks, loaded {rec['chunks_loaded']}, copied {rec['rows_copied']} rows")
        n = upsert_table(src, dst, *LOG_TABLE)
        log(f"  {LOG_TABLE[0]}: {n} rows checked")

        window = None
        if rec["range"]:
            lo, hi = rec["range"]
            dst_max_now = hi
            window = (lo if a.full else max(lo, hi - (a.lookback_chunks + 1) * a.chunk), dst_max_now)
        log("verify")
        problems = verify(src, dst, rec["range"], window, log)
        status.update(records=rec, problems=problems)
        if problems:
            status["outcome"] = "VERIFY_MISMATCH"
            code = 1
        else:
            status["outcome"] = "OK"
            code = 0
            save_state(a.root, fingerprint, target_host)
        return code
    except Skip as reason:
        status["outcome"] = f"SKIPPED_{reason.args[0]}"
        log(f"skipped: {reason.args[0]}")
        code = 0
        return code
    except Exception as exc:  # noqa: BLE001 - report type only, never connection details
        status["outcome"] = "ERROR"
        status["error_type"] = type(exc).__name__
        log(f"unexpected error: {type(exc).__name__}")
        code = 3
        return code
    finally:
        for conn in (src, dst):
            try:
                if conn is not None:
                    conn.rollback() if conn is src else conn.close()
                    if conn is src:
                        conn.close()
            except Exception:  # noqa: BLE001
                pass
        status["finished_at"] = dt.datetime.now(dt.timezone.utc).isoformat()
        status["duration_s"] = round(time.time() - t0, 1)
        status["exit_code"] = code
        write_status(a.root, status)


if __name__ == "__main__":
    sys.exit(main())
