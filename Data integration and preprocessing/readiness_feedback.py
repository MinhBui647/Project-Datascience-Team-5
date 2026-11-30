"""Stage 8 (information only): what the EDA readiness gate (TV4) last reported for TV2, and the open data requests.

Reads data/clean/readiness/{readiness_report.json, issues.csv} and docs/data_requests.csv. Never fails the pipeline.
Run alone: python readiness_feedback.py
"""
import hashlib
import json
import sys

import pandas as pd

from integrate import HERE, OUT_DIR

READY = OUT_DIR / "readiness"
REQUESTS = HERE.parent / "docs" / "data_requests.csv"


def main(person="TV2"):
    print("\n== Stage 8: feedback from EDA readiness")
    rep_file = READY / "readiness_report.json"
    if not rep_file.exists():
        print("no readiness report yet: TV4 runs EDA/reports/eda_matches_features/readiness.py (or python run_all.py)")
        return
    rep = json.loads(rep_file.read_text(encoding="utf-8"))
    sha = hashlib.sha256((OUT_DIR / "features.csv").read_bytes()).hexdigest()
    same = sha == rep["inputs"]["features_sha256"]
    print(f"last readiness: {rep['verdict']} at {rep['created_at']} "
          f"({'for this features.csv' if same else 'for the PREVIOUS features.csv: TV4 must rerun readiness.py'})")
    if (READY / "issues.csv").exists():
        issues = pd.read_csv(READY / "issues.csv", encoding="utf-8-sig")
        notify = issues.notify.fillna("").str.split(",").apply(lambda v: person in v)
        mine = issues[issues.owner.eq(person) & ~issues.severity.eq("INFO")]
        fyi = issues[notify & ~issues.owner.eq(person) & ~issues.severity.eq("INFO")]
        print(f"issues for {person}: {len(mine)} to fix, {len(fyi)} to know -> data/clean/readiness/ISSUES_{person}.md")
        for r in mine.itertuples():
            print(f"  [{r.severity} {r.code}] {str(r.detail)[:110]}")
    if REQUESTS.exists():
        dr = pd.read_csv(REQUESTS, encoding="utf-8-sig")
        todo = dr[dr.owner.eq(person) & dr.status.isin(["open", "accepted"])]
        print(f"open data requests for {person}: {todo.request_id.tolist()} (docs/data_requests.csv)")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    main()
