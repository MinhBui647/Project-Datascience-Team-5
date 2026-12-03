#!/usr/bin/env python3
"""Run SQL on the CockroachDB cluster using psycopg (replaces a flaky psql.exe).

Examples (from the repo root; the password is asked at a hidden prompt):
  python scripts/cloud/cloud_sql.py --db defaultdb -c "SELECT version()" -c "CREATE DATABASE IF NOT EXISTS epl_raw_storage_v2"
  python scripts/cloud/cloud_sql.py --db epl_raw_storage_v2 -f sql/schema/raw_schema_v2.sql
Host defaults to the cluster in docs/CLOUD_DEPLOYMENT.md; override with --host or EPL_CLOUD_HOST.

The password is typed at a hidden prompt (or read from PGPASSWORD); it is never
printed and never put on the command line.
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys

import psycopg

DEFAULT_HOST = os.environ.get("EPL_CLOUD_HOST", "lucid-roc-37268.j77.aws-ap-southeast-1.cockroachlabs.cloud")
DEFAULT_CERT = (os.path.join(os.environ["APPDATA"], "postgresql", "root.crt") if os.environ.get("APPDATA")
                else os.path.join(os.path.expanduser("~"), ".postgresql", "root.crt"))


def show(cur: psycopg.Cursor) -> None:
    if cur.description:
        names = [d.name for d in cur.description]
        print(" | ".join(names))
        for row in cur.fetchall():
            print(" | ".join("" if v is None else str(v) for v in row))


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--host", default=DEFAULT_HOST)
    p.add_argument("--port", type=int, default=26257)
    p.add_argument("--user", default="raw_admin")
    p.add_argument("--db", default="defaultdb")
    p.add_argument("--sslmode", default="verify-full")
    p.add_argument("--sslrootcert", default=DEFAULT_CERT)
    p.add_argument("--no-password", action="store_true", help="for the insecure local test cluster")
    class Add(argparse.Action):  # keeps -c / -f in the order they were typed
        def __call__(self, parser, ns, values, option_string=None):
            ns.work.append((option_string, values))
    p.set_defaults(work=[])
    p.add_argument("-c", action=Add, help="SQL statement (repeatable)")
    p.add_argument("-f", action=Add, help="SQL file (repeatable)")
    a = p.parse_args()
    if not a.work:
        p.error("give at least one -c or -f")

    kwargs = dict(host=a.host, port=a.port, user=a.user, dbname=a.db, sslmode=a.sslmode,
                  autocommit=True, connect_timeout=20, application_name="epl_cloud_sql")
    if a.sslmode != "disable":
        kwargs["sslrootcert"] = a.sslrootcert
    if not a.no_password:
        kwargs["password"] = os.environ.get("PGPASSWORD") or getpass.getpass(f"Mat khau cua {a.user} (an ky tu): ")

    try:
        conn = psycopg.connect(**kwargs)
    except psycopg.OperationalError as exc:
        print("KET NOI THAT BAI:", str(exc).strip().splitlines()[0] if str(exc).strip() else exc)
        return 2

    work = [(k, v if k == "-c" else open(v, encoding="utf-8").read()) for k, v in a.work]
    print(f"Da ket noi toi {a.host} / database {a.db} voi user {a.user}")
    rc = 0
    with conn, conn.cursor() as cur:
        for kind, sql in work:
            label = sql.strip().splitlines()[0][:70] if kind == "-c" else "(noi dung file SQL)"
            try:
                cur.execute(sql)
                print(f"OK    {kind} {label}")
                show(cur)
            except psycopg.Error as exc:
                print(f"LOI   {kind} {label}\n      {str(exc).strip().splitlines()[0]}")
                rc = 1
                break
    return rc


if __name__ == "__main__":
    sys.exit(main())
