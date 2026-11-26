"""Stage 7: data contract published by Integration (TV2) for EDA readiness (TV4) and Training (TV7).

Writes into data/clean/:
  feature_spec.csv      one row per column of matches.csv and features.csv (machine-readable DATA_DICTIONARY)
  source_freshness.json last date each source has data for, lag versus the latest played match
  source_manifest.json  + block "outputs": SHA256 / rows / columns of every published file
  qa_report.json, features_report.json  + key "schema_version"

Run alone:        python contract.py
Create contract:  python contract.py --init-contract   (writes config/data_contract.json from clean.py constants)
"""
import hashlib
import json
import sys
from datetime import datetime, timezone

import pandas as pd

import data_dictionary as dd
from integrate import HERE, OUT_DIR

CONTRACT_FILE = HERE.parent / "config" / "data_contract.json"
SPEC_FILE = OUT_DIR / "feature_spec.csv"
FRESHNESS_FILE = OUT_DIR / "source_freshness.json"
MANIFEST_FILE = OUT_DIR / "source_manifest.json"

TIMING = {dd.ID: "id", dd.PRE: "pre_match", dd.LATE: "late", dd.POST: "post_match",
          dd.TARGET: "target", dd.FLAG: "flag"}
MODEL_INPUT_TIMINGS = {"pre_match", "late"}

# source -> (description, function(matches) -> boolean Series "this played match has data from the source")
SOURCES = {
    "football_data": ("kết quả, cú sút, kèo (football-data.co.uk)",
                      lambda m: m.result.notna() & ~m.provisional.astype(str).str.lower().eq("true")),
    "understat": ("xG (Understat)", lambda m: m.home_xg.notna()),
    "fotmob": ("thống kê trận (FotMob)", lambda m: m.home_possession.notna()),
    "odds": ("kèo trung bình thị trường (football-data)",
             lambda m: m[[c for c in m.columns if c.endswith("_odds")]].notna().any(axis=1)),
}

# feature-name pattern -> (group, source); first match wins, so specific patterns come first
GROUPS = [
    (("xg_n5", "xg5", "xga5"), "xg_form", "understat"),
    (("fm_n5", "possession5", "pass_accuracy5", "big_chances", "box_", "xgot"), "fotmob_form", "fotmob"),
    (("odds_",), "odds", "odds"),
    (("elo",), "elo", "football_data"),
    (("h2h_",), "head_to_head", "football_data"),
    (("position", "ppg", "_played", "_pg"), "table", "football_data"),
    (("rest_days", "form_age_days", "promoted", "window_n5"), "schedule", "football_data"),
    (("league_home_adv", "no_crowd"), "league_context", "football_data"),
    (("form", "wins5", "draws5", "losses5", "points5", "goals_for5", "goals_against5", "shots_on_target5",
      "perf_vs_elo5"), "form", "football_data"),
]


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_contract():
    if not CONTRACT_FILE.exists():
        raise SystemExit(f"missing {CONTRACT_FILE}: run 'python contract.py --init-contract' once")
    return json.loads(CONTRACT_FILE.read_text(encoding="utf-8"))


def init_contract():
    """One-off: export the constants hard-coded in clean.py / validate.py into config/data_contract.json."""
    import clean
    import validate
    if CONTRACT_FILE.exists():
        print(f"{CONTRACT_FILE} already exists, not overwritten")
        return
    contract = {
        "schema_version": 1,
        "ranges": {c: list(v) for c, v in clean.RANGES.items()},
        "possession_tolerance": clean.POSSESSION_TOLERANCE,
        "fotmob_min_season_coverage": clean.FM_MIN_SEASON_COVERAGE,
        "referee_min_matches": clean.REFEREE_MIN_MATCHES,
        "closed_doors": [str(d.date()) for d in clean.CLOSED_DOORS],
        "season_matches": clean.SEASON_MATCHES,
        "known_short_seasons": sorted(validate.KNOWN_INCOMPLETE),
        "freshness_max_lag_days": 7,
    }
    CONTRACT_FILE.parent.mkdir(parents=True, exist_ok=True)
    CONTRACT_FILE.write_text(json.dumps(contract, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"created {CONTRACT_FILE} ({len(contract['ranges'])} value ranges)")


def group_of(column):
    for patterns, group, source in GROUPS:
        if any(p in column for p in patterns):
            return group, source
    return "other", ""


def build_spec(m, f, schema_version):
    match_spec = dd.expand(dd.MATCH_COLUMNS)
    feat_spec = {**{c: (v[0], v[1], v[3]) for c, v in match_spec.items()}, **dd.expand(dd.FEATURE_COLUMNS)}
    feature_cols = set(dd.expand(dd.FEATURE_COLUMNS))
    rows, missing = [], []
    for file, df, spec in [("matches.csv", m, match_spec), ("features.csv", f, feat_spec)]:
        played = df[df.status == "played"]
        for col in df.columns:
            if col not in spec:
                missing.append(f"{file}:{col}")
                continue
            d = spec[col]
            timing = TIMING.get(d[3] if file == "matches.csv" else d[2], "unknown")
            source = d[2] if file == "matches.csv" else ""
            group = ""
            if file == "features.csv" and col in feature_cols:
                group, source = group_of(col)
            filled = df.loc[df[col].notna(), "season"]
            rows.append({
                "file": file, "column": col, "dtype": dd.type_name(df[col]),
                "description": d[0], "domain": d[1], "group": group, "source": source, "timing": timing,
                "model_input_allowed": file == "features.csv" and col in feature_cols and timing in MODEL_INPUT_TIMINGS,
                "first_valid_season": filled.min() if len(filled) else "",
                "missing_played": round(float(played[col].isna().mean()), 4) if len(played) else None,
                "schema_version": schema_version,
            })
    return pd.DataFrame(rows), missing


def check_schema_change(spec, schema_version):
    """Adding / removing a column without bumping schema_version is an error: EDA must re-approve."""
    if not SPEC_FILE.exists():
        return None
    old = pd.read_csv(SPEC_FILE)
    old_version = int(old.schema_version.iloc[0]) if len(old) else 0
    key = lambda d: set(zip(d.file, d.column))
    added, removed = sorted(key(spec) - key(old)), sorted(key(old) - key(spec))
    if (added or removed) and schema_version <= old_version:
        return (f"columns changed (added {added}, removed {removed}) but schema_version is still {schema_version}: "
                f"bump schema_version in {CONTRACT_FILE.name} and log it in docs/CHANGELOG_SCHEMA.md")
    return None


def build_freshness(m, max_lag):
    played = m[m.status == "played"].copy()
    played["d"] = pd.to_datetime(played.date)
    latest = played.d.max()
    current = played[played.season == played.season.max()]
    out = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
           "latest_played_match": str(latest.date()), "current_season": str(played.season.max()),
           "max_lag_days": max_lag, "sources": {}}
    for name, (desc, has) in SOURCES.items():
        mask = has(played)
        last = played.loc[mask, "d"].max()
        lag = int((latest - last).days) if pd.notna(last) else None
        out["sources"][name] = {
            "description": desc,
            "last_match_with_data": str(last.date()) if pd.notna(last) else None,
            "lag_days": lag,
            "stale": lag is None or lag > max_lag,
            "current_season_coverage": round(float(has(current).mean()), 4) if len(current) else None,
        }
    up = m[m.status == "upcoming"]
    out["upcoming_matches"] = len(up)
    return out


def file_entry(path):
    entry = {"sha256": sha256_file(path), "bytes": path.stat().st_size}
    if path.suffix == ".csv":
        df = pd.read_csv(path, low_memory=False)
        entry.update(rows=len(df), columns=df.shape[1])
    return entry


def add_key(path, key, value):
    data = json.loads(path.read_text(encoding="utf-8"))
    data[key] = value
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, default=str), encoding="utf-8")


def main():
    print("\n== Stage 7: data contract")
    contract = load_contract()
    version = int(contract["schema_version"])
    m = pd.read_csv(OUT_DIR / "matches.csv", low_memory=False)
    f = pd.read_csv(OUT_DIR / "features.csv", low_memory=False)
    errors = []

    spec, missing = build_spec(m, f, version)
    if missing:
        errors.append(f"no description in data_dictionary.py for: {missing}")
    change = check_schema_change(spec, version)
    if change:
        errors.append(change)
    other = spec[(spec.file == "features.csv") & spec.model_input_allowed & (spec.group == "other")]
    if len(other):
        errors.append(f"features without a group (extend GROUPS in contract.py): {other.column.tolist()}")
    if errors:  # keep the previous spec so the next run still detects the change
        for e in errors:
            print(f"  FAILED : {e}")
        return False
    spec.to_csv(SPEC_FILE, index=False, encoding="utf-8")

    fresh = build_freshness(m, int(contract.get("freshness_max_lag_days", 7)))
    FRESHNESS_FILE.write_text(json.dumps(fresh, ensure_ascii=False, indent=2), encoding="utf-8")

    for name in ["qa_report.json", "features_report.json"]:
        add_key(OUT_DIR / name, "schema_version", version)

    published = ["matches.csv", "features.csv", "feature_spec.csv", "source_freshness.json",
                 "qa_report.json", "features_report.json", "cleaning_log.csv"]
    outputs = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
               "schema_version": version, "contract_sha256": sha256_file(CONTRACT_FILE),
               "files": {n: file_entry(OUT_DIR / n) for n in published if (OUT_DIR / n).exists()}}
    manifest = json.loads(MANIFEST_FILE.read_text(encoding="utf-8")) if MANIFEST_FILE.exists() else {}
    manifest["outputs"] = outputs
    MANIFEST_FILE.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    n_inputs = int(spec[spec.file == "features.csv"].model_input_allowed.sum())
    print(f"feature_spec.csv    : {len(spec)} columns ({n_inputs} allowed as model inputs), schema v{version}")
    for name, s in fresh["sources"].items():
        flag = "STALE" if s["stale"] else "ok"
        print(f"freshness {name:13s}: {s['last_match_with_data']} (lag {s['lag_days']} days) {flag}")
    print(f"manifest outputs    : {len(outputs['files'])} files, features.csv sha256 "
          f"{outputs['files']['features.csv']['sha256'][:12]}...")
    return True


if __name__ == "__main__":
    if "--init-contract" in sys.argv:
        init_contract()
    else:
        sys.exit(0 if main() else 1)
