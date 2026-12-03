"""Read cleaned datasets from schema "clean" (read-only).
"""
from __future__ import annotations

import argparse
import io
import sys
from pathlib import Path

from publish_clean import Rejected, connect, content_hash, csv_bytes


def fetch(cur, dataset: str, build_id: str | None = None) -> tuple[str, list[str], list[list]]:
    """(build_id, columns, rows) of one dataset, in the original order."""
    if build_id is None:
        cur.execute("""SELECT build_id, column_list, content_sha256
                       FROM clean.latest_datasets WHERE dataset = %s""", (dataset,))
    else:
        cur.execute("""SELECT d.build_id, d.column_list, d.content_sha256
                       FROM clean.datasets d JOIN clean.builds b ON b.build_id = d.build_id
                       WHERE b.is_published AND d.dataset = %s AND d.build_id = %s""", (dataset, build_id))
    found = cur.fetchone()
    if found is None:
        raise Rejected(f"no published data for {dataset}" + (f" in build {build_id}" if build_id else ""))
    bid, column_list, sha = found
    columns = [c["name"] for c in column_list]
    cur.execute("SELECT data FROM clean.records WHERE build_id = %s AND dataset = %s ORDER BY row_no",
                (bid, dataset))
    rows = [[data.get(c) or "" for c in columns] for (data,) in cur.fetchall()]
    if content_hash(columns, rows) != sha:
        raise Rejected(f"{dataset} in build {bid}: stored data differs from the published hash")
    return bid, columns, rows


def read_clean(dataset: str, build_id: str | None = None):
    """A pandas DataFrame, with the same column types as reading the original CSV."""
    import pandas as pd
    with connect() as conn:
        conn.read_only = True
        with conn.cursor() as cur:
            bid, columns, rows = fetch(cur, dataset, build_id)
    frame = pd.read_csv(io.BytesIO(csv_bytes(columns, rows)), low_memory=False)
    frame.attrs["build_id"] = bid
    return frame


def show_list(cur) -> None:
    cur.execute("""SELECT b.build_id, b.published_at, b.published_by, b.is_published, d.dataset,
                          d.row_count, b.note
                   FROM clean.builds b JOIN clean.datasets d ON d.build_id = b.build_id
                   ORDER BY b.published_at DESC, b.build_id, d.dataset""")
    last = None
    for bid, when, who, published, dataset, rows, note in cur.fetchall():
        if bid != last:
            state = "" if published else "  [WITHDRAWN]"
            print(f"{bid}  {when:%Y-%m-%d %H:%M}  by={who}{state}" + (f"  note: {note}" if note else ""))
            last = bid
        print(f"    {dataset:20} {rows} rows")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--list", action="store_true", help="list publishes and exit")
    parser.add_argument("--out", type=Path, help="destination folder; files in it are overwritten")
    parser.add_argument("--dataset", action="append", help="only this dataset (repeatable)")
    parser.add_argument("--build", help="take the datasets of this build instead of the latest")
    args = parser.parse_args()
    if not args.list and args.out is None:
        parser.error("--out is required unless --list is used")
    try:
        with connect() as conn:
            conn.read_only = True
            with conn.cursor() as cur:
                if args.list:
                    show_list(cur)
                    return 0
                names = args.dataset
                if not names:
                    if args.build:
                        cur.execute("SELECT dataset FROM clean.datasets WHERE build_id = %s", (args.build,))
                    else:
                        cur.execute("SELECT dataset FROM clean.latest_datasets")
                    names = sorted(r[0] for r in cur.fetchall())
                if not names:
                    raise Rejected("no published data")
                results = {name: fetch(cur, name, args.build) for name in names}
        args.out.mkdir(parents=True, exist_ok=True)
        for name, (bid, columns, rows) in results.items():
            (args.out / f"{name}.csv").write_bytes(csv_bytes(columns, rows))
            print(f"verified and saved {name}.csv ({len(rows)} rows, build {bid})")
        return 0
    except Rejected as e:
        print(f"REJECTED: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
