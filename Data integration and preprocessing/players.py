"""Stage 5b: data/clean/player_matches.csv - one row per squad player per played Premier League match (module 4b).

Source: data/raw_data/fpl_api/fpl_merged_gw_<season>.csv (Fantasy Premier League), only the seasons that have the
`starts` column (2022/23 on; earlier files only know minutes, so "started" cannot be told from "came on early").
The running season's file is written by update_current_season.py from the FPL live API.

Every row is joined to matches.csv (match_id, club_id) and checked:
  - starts in {0, 1}, minutes in [0, 130]
  - each club has exactly 11 starters in each match (FPL's starts field), except club-matches where `starts` is empty:
    not recorded by FPL (2022/23 GW 1-15) or an ambiguous double gameweek
Fixes (counted in the report): verbatim duplicate rows dropped; starts not recorded -> empty instead of 0;
FPL assistant-manager cards (AM, 2024/25) dropped; goalkeeper code GKP (2026/27) -> GK.
  - every player-match row finds its match in matches.csv
Failures are written to player_matches_report.json and make the stage fail (exit code of run_prepare.py).
"""
import glob
import json
import re
import unicodedata
from pathlib import Path

import numpy as np
import pandas as pd

from integrate import MASTER_DIR, OUT_DIR, RAW_DIR

OUT_FILE = OUT_DIR / "player_matches.csv"
AVAIL_FILE = OUT_DIR / "player_availability.csv"
MISSING_PATTERN = str(RAW_DIR / "whoscored" / "missing_players_*.json")
AVAIL_COLUMNS = ["match_id", "season", "date", "bucket", "club_id", "opp_club_id", "player", "element", "fpl_name",
                 "name_match", "reason_category", "status", "is_injury", "is_suspended", "is_doubtful", "ws_rating"]
MIN_NAME_MATCH = 0.85          # share of absences that must find their FPL player
# an "Out" player who still played: previews are captured days before kick-off and some players pass a late fitness
# test (measured 3.0 % in 2026/27); a wrong name join would show far more. Above 5 % = the join is broken.
MAX_OUT_BUT_PLAYED = 0.05
REPORT_FILE = OUT_DIR / "player_matches_report.json"
PATTERN = str(RAW_DIR / "fpl_api" / "fpl_merged_gw_*.csv")
COLUMNS = ["match_id", "season", "round", "date", "kickoff_time", "fixture", "club_id", "opp_club_id", "was_home",
           "element", "name", "position", "team", "minutes", "starts", "total_points", "bps"]
MAX_MINUTES = 130


def season_of(path):
    """.../fpl_merged_gw_2025_2026.csv -> '2025/26'"""
    a, b = Path(path).stem.split("_")[-2:]
    return f"{a}/{b[-2:]}"


def load_raw():
    frames = []
    for path in sorted(glob.glob(PATTERN)):
        head = pd.read_csv(path, nrows=0, encoding="utf-8", encoding_errors="replace").columns
        if not {"starts", "minutes", "element", "fixture", "team"} <= set(head):
            continue   # seasons before 2022/23: no starts column
        d = pd.read_csv(path, encoding="utf-8", encoding_errors="replace", low_memory=False)
        d["season"] = season_of(path)
        frames.append(d)
    return pd.concat(frames, ignore_index=True)


def build(raw, matches):
    mapping = pd.read_csv(MASTER_DIR / "club_mapping.csv")
    # FPL renames clubs between seasons ("Ipswich" in 2024/25, "Ipswich Town" in 2026/27): accept every known name
    club = {}
    for col in ["name_standard", "name_football_data", "name_transfermarkt", "name_fotmob", "name_fpl"]:
        club.update({n: c for n, c in zip(mapping[col], mapping.club_id) if isinstance(n, str)})
    unknown = sorted(set(raw.team) - set(club))
    if unknown:
        raise ValueError(f"FPL team names without club_id - fix name_fpl in club_mapping.csv: {unknown}")
    d = raw.assign(club_id=raw.team.map(club))
    # FPL codes: goalkeepers are "GKP" from 2026/27 ("GK" before); "AM" (2024/25) is FPL's assistant-manager card,
    # not a player -> one code per position, managers removed
    managers = d.position.eq("AM")
    d = d[~managers].assign(position=lambda x: x.position.replace({"GKP": "GK"}))
    # the raw file repeats some player-fixture rows verbatim (e.g. 2025/26 GW 2-9, one Bournemouth player)
    dup = d.duplicated(["season", "fixture", "element"])
    fixes = {"duplicate_rows_dropped": int(dup.sum()), "manager_rows_dropped": int(managers.sum()),
             "positions": sorted(d.position.dropna().unique())}
    d = d[~dup].copy()
    d["was_home"] = d.was_home.astype(str).str.lower().eq("true")
    # opponent: the other club of the same fixture (FPL's opponent_team id changes meaning every season)
    sides = d.groupby(["season", "fixture"]).club_id.unique()
    two = sides[sides.map(len) == 2]
    other = {(s, f, c): next(x for x in clubs if x != c) for (s, f), clubs in two.items() for c in clubs}
    d["opp_club_id"] = [other.get((s, f, c)) for s, f, c in zip(d.season, d.fixture, d.club_id)]
    home = np.where(d.was_home, d.club_id, d.opp_club_id)
    away = np.where(d.was_home, d.opp_club_id, d.club_id)
    key = matches.set_index(["season", "home_club_id", "away_club_id"])
    idx = pd.MultiIndex.from_arrays([d.season, home, away])
    found = idx.isin(key.index)
    d["match_id"] = pd.Series(key.match_id.reindex(idx).values, index=d.index).where(found)
    d["date"] = pd.Series(key.date.reindex(idx).values, index=d.index).where(found)
    d["kickoff_time"] = pd.to_datetime(d.kickoff_time, utc=True).dt.strftime("%Y-%m-%dT%H:%MZ")
    for c in ["minutes", "starts", "total_points", "bps", "round", "fixture", "element"]:
        d[c] = pd.to_numeric(d[c], errors="coerce").astype("Int64")
    # FPL started recording `starts` mid-2022/23 (GW 16): before that every row is 0 although players played.
    # A club-match with nobody "starting" but minutes played = not recorded, not "nobody started" -> empty
    g = d.groupby(["season", "fixture", "club_id"])
    not_recorded = g.starts.transform("sum").eq(0) & g.minutes.transform("sum").gt(0)
    fixes["club_matches_starts_not_recorded"] = int(d[not_recorded].groupby(["season", "fixture", "club_id"]).ngroups)
    fixes["starts_not_recorded_by_season"] = d[not_recorded].groupby("season").fixture.nunique().to_dict()
    d.loc[not_recorded, "starts"] = pd.NA
    # FPL marks a match finished (finished_provisional) before the score sources publish it: matches.csv still has it
    # as upcoming. Its player rows wait for the next update instead of describing a match without a result.
    waiting = d.match_id.isin(set(matches.match_id[matches.status.ne("played")]))
    fixes["rows_waiting_for_result"] = int(waiting.sum())
    fixes["matches_waiting_for_result"] = sorted(d.loc[waiting, "match_id"].unique().tolist())
    return d[~waiting].copy(), fixes


def checks(d, matches):
    played = set(matches.match_id[matches.status.eq("played")])
    res = {}

    def check(name, ok, detail=""):
        res[name] = {"passed": bool(ok), "detail": detail}

    check("every row joined to matches.csv", d.match_id.notna().all(),
          f"{int(d.match_id.isna().sum())} rows without match "
          f"{d[d.match_id.isna()][['season', 'fixture', 'team']].drop_duplicates().head(5).to_dict('records')}")
    check("only played matches", d.match_id.dropna().isin(played).all())
    check("starts in {0, 1}", d.starts.dropna().isin([0, 1]).all())
    check("position in {GK, DEF, MID, FWD}", d.position.isin(["GK", "DEF", "MID", "FWD"]).all(),
          str(sorted(set(d.position.dropna()) - {"GK", "DEF", "MID", "FWD"})))
    check(f"minutes in [0, {MAX_MINUTES}]", d.minutes.dropna().between(0, MAX_MINUTES).all())
    check("one row per (match, player)", not d.duplicated(["match_id", "element"]).any(),
          f"{int(d.duplicated(['match_id', 'element']).sum())} duplicates")
    xi = d.dropna(subset=["match_id"]).groupby(["match_id", "club_id"]).starts.agg(["sum", "count", lambda s: s.isna().any()])
    xi.columns = ["starters", "rows", "ambiguous"]
    clear = xi[~xi.ambiguous]
    bad = clear[clear.starters != 11]
    check("11 starters per club per match", bad.empty,
          f"{len(bad)} of {len(clear)} club-matches; e.g. {bad.head(5).reset_index().to_dict('records')}")
    started_no_minutes = d.starts.eq(1) & d.minutes.eq(0)
    check("a starter has minutes > 0", not started_no_minutes.any(), f"{int(started_no_minutes.sum())} rows")
    per_season = d.groupby("season").match_id.nunique()
    coverage = {s: f"{n} / {int(matches[matches.season.eq(s) & matches.status.eq('played')].shape[0])}"
                for s, n in per_season.items()}
    return res, coverage, int(xi.ambiguous.sum())


def norm(name: str) -> list[str]:
    """'Jurriën Timber' -> ['jurrien', 'timber'] (accents and punctuation removed)."""
    s = unicodedata.normalize("NFKD", str(name)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z ]", " ", s).split()


def match_player(ws: str, roster: pd.DataFrame):
    """WhoScored short name -> (element, FPL full name, rule) among the club's FPL players of the season."""
    t = norm(ws)
    full = roster.assign(tok=roster.name.map(norm))
    for rule, ok in [("exact", lambda r: r == t),
                     ("tokens", lambda r: set(t) <= set(r)),
                     ("last_name", lambda r: bool(t) and t[-1] in r and (len(t) == 1 or t[0][0] == r[0][0]))]:
        hit = full[full.tok.map(ok)]
        if len(hit) == 1:
            return int(hit.element.iloc[0]), hit.name.iloc[0], rule
    return None, None, "none"


def build_availability(players: pd.DataFrame, matches: pd.DataFrame):
    """data/clean/player_availability.csv: one row per absent player per match (played + upcoming previews)."""
    files = sorted(glob.glob(MISSING_PATTERN))
    if not files:
        return None, {}
    mapping = pd.read_csv(MASTER_DIR / "club_mapping.csv")
    club = {}
    for col in ["name_standard", "name_football_data", "name_transfermarkt", "name_fotmob", "name_fpl"]:
        club.update({n: c for n, c in zip(mapping[col], mapping.club_id) if isinstance(n, str)})
    rows = []
    for path in files:
        label = Path(path).stem.split("_", 2)[-1]                         # 2026_2027
        season = f"{label[:4]}/{label[-2:]}"
        snap = json.loads(Path(path).read_text(encoding="utf-8"))
        roster = players[players.season.eq(season)][["club_id", "element", "name"]].drop_duplicates()
        key = matches[matches.season.eq(season)].set_index(["home_club_id", "away_club_id"]).match_id
        for a in snap.get("absences", []):
            me, opp = club.get(a["team"]), club.get(a["opponent"])
            home, away = (me, opp) if a["side"] == "home" else (opp, me)
            el, fpl, rule = match_player(a["player"], roster[roster.club_id.eq(me)])
            rows.append({"match_id": key.get((home, away)), "season": season, "date": a["date"],
                         "bucket": a["bucket"], "club_id": me, "opp_club_id": opp, "player": a["player"],
                         "element": el, "fpl_name": fpl, "name_match": rule,
                         "reason_category": a.get("reason_category"), "status": a.get("status"),
                         "is_injury": bool(a.get("is_injury")), "is_suspended": bool(a.get("is_suspended")),
                         "is_doubtful": bool(a.get("is_doubtful")), "ws_rating": a.get("rating")})
    av = pd.DataFrame(rows, columns=AVAIL_COLUMNS).drop_duplicates(["match_id", "club_id", "player"])
    av["element"] = av.element.astype("Int64")
    # consistency with what happened: an "Out" player of a played match should have no minutes in it
    played = av[av.bucket.eq("played") & av.status.eq("Out") & av.element.notna()]
    mins = players.set_index(["match_id", "element"]).minutes
    got = [mins.get((m, e)) for m, e in zip(played.match_id, played.element)]
    out_but_played = float(np.mean([g is not None and g > 0 for g in got])) if len(got) else 0.0
    res = {}

    def check(name, ok, detail=""):
        res[name] = {"passed": bool(ok), "detail": detail}

    check("every absence joined to a match of matches.csv", av.match_id.notna().all(),
          f"{int(av.match_id.isna().sum())} rows; {av[av.match_id.isna()][['date', 'club_id', 'opp_club_id']].drop_duplicates().head(3).to_dict('records')}")
    check("status in {Out, Doubtful}", av.status.isin(["Out", "Doubtful"]).all(), str(av.status.unique()))
    rate = float(av.element.notna().mean()) if len(av) else 1.0
    check(f"absent player found in FPL squad (>= {MIN_NAME_MATCH:.0%})", rate >= MIN_NAME_MATCH,
          f"{rate:.1%}; not found e.g. {av[av.element.isna()].player.head(5).tolist()}")
    check(f"'Out' players who still played <= {MAX_OUT_BUT_PLAYED:.0%}", out_but_played <= MAX_OUT_BUT_PLAYED,
          f"{out_but_played:.1%} of {len(got)}")
    info = {"rows": len(av), "by_bucket": av.bucket.value_counts().to_dict(), "by_status": av.status.value_counts().to_dict(),
            "name_match": av.name_match.value_counts().to_dict(), "name_match_rate": round(rate, 4),
            "out_but_played_rate": round(out_but_played, 4), "checks": res}
    return av, info


def main():
    print("\n== Stage 5b: player_matches.csv (module 4b)")
    matches = pd.read_csv(OUT_DIR / "matches.csv", low_memory=False)
    d, fixes = build(load_raw(), matches)
    res, coverage, ambiguous = checks(d, matches)
    failed = [k for k, v in res.items() if not v["passed"]]
    out = d[COLUMNS].sort_values(["season", "date", "match_id", "club_id", "starts", "minutes"],
                                 ascending=[True, True, True, True, False, False])
    out.to_csv(OUT_FILE, index=False)
    report = {"rows": len(out), "players": int(out.element.nunique()), "seasons": sorted(out.season.unique()),
              "matches_per_season": coverage, "club_matches_with_ambiguous_starts": ambiguous, "fixes": fixes,
              "checks": len(res), "passed": len(res) - len(failed), "failed": failed, "details": res}
    av, av_info = build_availability(d, matches)
    if av is not None:
        av.to_csv(AVAIL_FILE, index=False)
        report["availability"] = av_info
        failed += [f"availability: {k}" for k, v in av_info["checks"].items() if not v["passed"]]
        report["failed"] = failed
        print(f"player_availability: {av_info['rows']} absences {av_info['by_bucket']}, {av_info['by_status']}; "
              f"FPL name found {av_info['name_match_rate']:.1%} {av_info['name_match']}; "
              f"'Out' but played {av_info['out_but_played_rate']:.1%}")
        for k, v in av_info["checks"].items():
            if not v["passed"]:
                print(f"  FAILED : availability: {k} ({v['detail']})")
    REPORT_FILE.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    print(f"player_matches.csv : {len(out)} rows, {report['players']} players, seasons {report['seasons']}")
    print(f"matches per season : {coverage}")
    print(f"fixes              : {fixes}")
    print(f"checks             : {report['passed']}/{report['checks']} passed")
    for k in [k for k in failed if k in res]:        # availability failures are printed above
        print(f"  FAILED : {k} ({res[k]['detail']})")
    return not failed


if __name__ == "__main__":
    import sys
    sys.exit(0 if main() else 1)
