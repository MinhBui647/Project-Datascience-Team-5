import hashlib
import io
import json
import os
import sys
import time
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import requests

import clean
import integrate
import normalize
from integrate import CURRENT_SEASON, FIRST_SEASON, LAST_SEASON, OUT_DIR, RAW_DIR

UA = {"User-Agent": "Mozilla/5.0"}
SEASON_CODE = f"{LAST_SEASON % 100:02d}{(LAST_SEASON + 1) % 100:02d}"         # "2627"
SEASON_DIR_LABEL = f"{LAST_SEASON}_{LAST_SEASON + 1}"                          # "2026_2027"
FD_FILE = RAW_DIR / "football_data_co_uk" / f"football_data_raw_{SEASON_CODE}.csv"
US_FILE = RAW_DIR / "understat" / "understat_matches_all_2014_2027.csv"
FPL_FIXTURES_FILE = RAW_DIR / "fpl_api" / f"fpl_fixtures_{SEASON_DIR_LABEL}.csv"
FPL_TEAMS_FILE = RAW_DIR / "fpl_api" / f"fpl_teams_{SEASON_DIR_LABEL}.csv"
FM_FIXTURES_FILE = integrate.FOTMOB_DIR / f"fotmob_fixtures_{SEASON_DIR_LABEL}.json"
FM_API = "https://www.fotmob.com/api/data"
MATCHES_FILE = OUT_DIR / "matches.csv"
UPDATE_LOG = OUT_DIR / "update_log.csv"
SOURCE_MANIFEST = OUT_DIR / "source_manifest.json"
FPL_WINDOW_FILE = RAW_DIR / "fpl_api" / f"fpl_upcoming_window_{SEASON_DIR_LABEL}.json"   # crawler's window (lineage)
# one row per player per finished fixture (same layout as fpl_merged_gw_<season>.csv of past seasons; L1 / L2)
FPL_PLAYERS_FILE = RAW_DIR / "fpl_api" / f"fpl_merged_gw_{SEASON_DIR_LABEL}.csv"
FPL_API_ROOT = "https://fantasy.premierleague.com/api"
# players missing each match (injured / suspended / doubtful), from the crawler's WhoScored previews (module 4b)
MISSING_FILE = RAW_DIR / "whoscored" / f"missing_players_{SEASON_DIR_LABEL}.json"
# Upcoming fixtures = a window of UPCOMING_ROUNDS gameweeks that slides one gameweek forward WINDOW_SHIFT_LEAD
# before the next gameweek's first kick-off (same rule as crawler_pipeline/daily_raw_crawler.py::build_upcoming_window)
CONTRACT_FILE = integrate.HERE.parent / "config" / "data_contract.json"
# sources switched off in config/data_contract.json::disabled_sources are never downloaded (their past data stays)
DISABLED_SOURCES = (json.loads(CONTRACT_FILE.read_text(encoding="utf-8")).get("disabled_sources", {})
                    if CONTRACT_FILE.exists() else {})
UPCOMING_ROUNDS = 5
WINDOW_SHIFT_LEAD = pd.Timedelta(days=2)
POSTPONED_GRACE = pd.Timedelta(days=1)   # kicked off more than this long ago and still no result -> postponed

HF_REPO = "Toibinguz/epl-premier-league-dataset"
HF_API = f"https://huggingface.co/api/datasets/{HF_REPO}"
HF_FILES = f"https://huggingface.co/datasets/{HF_REPO}/resolve"
CRAWLER_DIR = f"{SEASON_DIR_LABEL}_new"                                       # "2026_2027_new"
# the dataset is private since 03/12/2026: same token rule as upload.py (HF_TOKEN, else access_token_hf.txt, gitignored)
_TOKEN_FILE = integrate.HERE.parent / "access_token_hf.txt"
_HF_TOKEN = os.environ.get("HF_TOKEN") or (_TOKEN_FILE.read_text(encoding="utf-8").strip()
                                           if _TOKEN_FILE.exists() else None)
HF_HEADERS = {**UA, **({"Authorization": f"Bearer {_HF_TOKEN}"} if _HF_TOKEN else {})}


# ---------------------------------------------------------------- 1a. write raw files (same rules for any origin)
def sha256(data):
    return hashlib.sha256(data).hexdigest()


def git_blob_sha1(data):
    """Id Hugging Face (git) gives a non-LFS file: sha1 of 'blob <size>\\0' + content."""
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def write_football_data(content, origin):
    new = pd.read_csv(io.BytesIO(content), encoding="latin-1").dropna(subset=["HomeTeam", "FTHG"])
    old_rows = 0
    if FD_FILE.exists():
        old_rows = len(pd.read_csv(FD_FILE, encoding="latin-1").dropna(subset=["HomeTeam", "FTHG"]))
    if len(new) < old_rows:  # a snapshot must never lose matches
        print(f"  football-data ({origin}): {len(new)} matches < local {old_rows}, local file kept")
        return
    FD_FILE.write_bytes(content)
    print(f"  football-data ({origin}): {old_rows} -> {len(new)} matches")


def write_understat(dates, origin):
    """dates = 'dates' list of Understat getLeagueData; upsert by understat_id into the all-seasons CSV."""
    rows = []
    for m in dates:
        fc = m.get("forecast") or {}
        rows.append({"season": SEASON_DIR_LABEL, "understat_id": int(m["id"]), "datetime": m["datetime"],
                     "is_result": bool(m["isResult"]), "home_team": m["h"]["title"], "away_team": m["a"]["title"],
                     "home_goals": m["goals"]["h"], "away_goals": m["goals"]["a"],
                     "home_xg": m["xG"]["h"], "away_xg": m["xG"]["a"],
                     "forecast_home": fc.get("w"), "forecast_draw": fc.get("d"), "forecast_away": fc.get("l")})
    new = pd.DataFrame(rows)
    old = pd.read_csv(US_FILE)
    played_before = int(old[old.season == SEASON_DIR_LABEL].is_result.astype(str).eq("True").sum())
    # a snapshot must never lose results: a match already played locally is not replaced by an unplayed copy
    old_played = set(old.loc[old.is_result.astype(str).eq("True"), "understat_id"])
    stale = new.understat_id.isin(old_played) & ~new.is_result.astype(bool)
    if stale.any():
        print(f"  understat ({origin}): snapshot older than local for {int(stale.sum())} played matches, local rows kept")
        new = new[~stale]
    merged = pd.concat([old[~old.understat_id.isin(new.understat_id)], new], ignore_index=True)  # upsert
    merged = merged.sort_values(["season", "datetime", "understat_id"]).reset_index(drop=True)
    merged.to_csv(US_FILE, index=False)
    played_after = int(merged[merged.season == SEASON_DIR_LABEL].is_result.astype(str).eq("True").sum())
    print(f"  understat ({origin}): {played_before} -> {played_after} played matches")


def write_fpl(fixtures, teams, origin):
    pd.DataFrame(fixtures).to_csv(FPL_FIXTURES_FILE, index=False)
    pd.DataFrame(teams)[["id", "code", "name", "short_name"]].to_csv(FPL_TEAMS_FILE, index=False)
    print(f"  fpl ({origin}): {len(fixtures)} fixtures, {len(teams)} teams")


def write_fpl_players(fixtures, bootstrap, origin, refresh_last=2):
    """fpl_merged_gw_<season>.csv for the running season from FPL's per-gameweek live endpoint: one row per squad
    player per finished fixture of his club (minutes 0 when he did not play), like the files of past seasons.
    Gameweeks already on disk are kept, except the last `refresh_last` ones (late corrections, bonus points)."""
    try:   # the live endpoint is FPL's anyway: use its current fixture list (a crawler snapshot can lag behind)
        fixtures = requests.get(f"{FPL_API_ROOT}/fixtures/", headers=UA, timeout=30).json()
    except Exception:
        pass
    fx = pd.DataFrame(fixtures)
    # finished_provisional: played, minutes / starts known; "finished" waits for bonus points (up to a day later).
    # The last `refresh_last` gameweeks are fetched again on every run, so late corrections still arrive
    done = fx.finished.astype(bool) | fx.get("finished_provisional", fx.finished).astype(bool)
    fx = fx[done & fx.event.notna()]
    if fx.empty:
        return
    old = pd.read_csv(FPL_PLAYERS_FILE) if FPL_PLAYERS_FILE.exists() else pd.DataFrame(columns=["GW"])
    gws = sorted(int(g) for g in fx.event.unique())
    keep_old = set(old.GW.dropna().astype(int)) & set(gws[:-refresh_last])
    teams = {t["id"]: t["name"] for t in bootstrap["teams"]}
    players = {e["id"]: e for e in bootstrap["elements"]}
    position = {t["id"]: t["singular_name_short"] for t in bootstrap["element_types"]}
    by_id = fx.set_index("id")
    rows, unplaced, history = [], 0, {}

    def side_of(element, fixture_id):
        """Club side of a player who changed club since (his bootstrap club is not in the fixture): his own
        match history (element-summary) says home / away for each fixture."""
        if element not in history:
            r = requests.get(f"{FPL_API_ROOT}/element-summary/{element}/", headers=UA, timeout=30)
            r.raise_for_status()
            history[element] = {h["fixture"]: h["was_home"] for h in r.json().get("history", [])}
        return history[element].get(fixture_id)
    for gw in [g for g in gws if g not in keep_old]:
        live = requests.get(f"{FPL_API_ROOT}/event/{gw}/live/", headers=UA, timeout=30)
        live.raise_for_status()
        for e in live.json()["elements"]:
            p = players.get(e["id"])
            done = [x for x in e["explain"] if x["fixture"] in by_id.index]
            if p is None or not done:
                continue
            starts = e["stats"].get("starts")
            for x in done:
                f = by_id.loc[x["fixture"]]
                minutes = next((s["value"] for s in x["stats"] if s["identifier"] == "minutes"), 0)
                if p["team"] in (f.team_h, f.team_a):
                    home = p["team"] == f.team_h
                elif minutes > 0:            # moved club after this fixture: look the side up
                    home = side_of(e["id"], int(x["fixture"]))
                    if home is None:
                        unplaced += 1
                        continue
                else:                        # did not play for a club he no longer belongs to: no row
                    unplaced += 1
                    continue
                club = f.team_h if home else f.team_a
                # a double gameweek has one "starts" total for both fixtures: split only when it is unambiguous
                st = starts if len(done) == 1 else (starts // len(done) if starts in (0, len(done)) else None)
                rows.append({"name": f"{p['first_name']} {p['second_name']}".strip(),
                             "position": position.get(p["element_type"]), "team": teams[club],
                             "element": e["id"], "fixture": int(x["fixture"]), "kickoff_time": f.kickoff_time,
                             "minutes": int(minutes), "starts": st, "was_home": home,
                             "opponent_team": int(f.team_a if home else f.team_h),
                             "team_h_score": f.team_h_score, "team_a_score": f.team_a_score,
                             "total_points": e["stats"].get("total_points") if len(done) == 1 else None,
                             "bps": e["stats"].get("bps") if len(done) == 1 else None,
                             "round": gw, "GW": gw})
    new = pd.DataFrame(rows)
    out = pd.concat([old[old.GW.isin(keep_old)], new], ignore_index=True).sort_values(["GW", "fixture", "element"])
    out["starts"] = out.starts.astype("Int64")
    out.to_csv(FPL_PLAYERS_FILE, index=False)
    print(f"  fpl players ({origin}): gameweeks {gws[0]}-{gws[-1]}, {len(out)} player-match rows "
          f"({len(new)} refreshed; {len(history)} players who changed club placed from their match history, "
          f"{unplaced} squad rows of former clubs without minutes skipped)")


def write_missing_players(snapshot, origin):
    """Absences per match (played + upcoming previews). A snapshot must never lose played-match absences."""
    played = lambda d: sum(1 for a in d.get("absences", []) if a.get("bucket") == "played")
    if MISSING_FILE.exists() and played(json.loads(MISSING_FILE.read_text(encoding="utf-8"))) > played(snapshot):
        print(f"  missing players ({origin}): snapshot has fewer played-match absences than the local file, kept local")
        return
    MISSING_FILE.parent.mkdir(parents=True, exist_ok=True)
    MISSING_FILE.write_text(json.dumps(snapshot, ensure_ascii=False), encoding="utf-8")
    up = [a for a in snapshot.get("absences", []) if a.get("bucket") == "upcoming"]
    print(f"  missing players ({origin}): {played(snapshot)} absences in played matches, {len(up)} in upcoming previews")


def write_fotmob_fixtures(league, origin):
    """Returns the finished, not cancelled matches of the season."""
    finished = [m for m in league["fixtures"]["allMatches"]
                if m["status"].get("finished") and not m["status"].get("cancelled")]
    old_finished = 0
    if FM_FIXTURES_FILE.exists():
        old = json.loads(FM_FIXTURES_FILE.read_text(encoding="utf-8"))
        old_finished = sum(bool(m["status"].get("finished")) for m in old["fixtures"]["allMatches"])
    if len(finished) >= old_finished:  # a snapshot must never lose results
        FM_FIXTURES_FILE.write_text(json.dumps(league, ensure_ascii=False), encoding="utf-8")
    return finished


def save_fotmob_detail(match_id, content):
    """raw_data/sofascore/cache_matches/<FotMob id>.json - one file per match id, so never duplicated."""
    if not integrate.parse_fotmob_match(json.loads(content)):
        return False
    integrate.FOTMOB_NEW_DIR.mkdir(parents=True, exist_ok=True)
    (integrate.FOTMOB_NEW_DIR / f"{match_id}.json").write_bytes(content)
    return True


# ---------------------------------------------------------------- 1b. default origin: the crawler's output on HF
def hf_revision():
    r = requests.get(HF_API, headers=HF_HEADERS, timeout=30)
    r.raise_for_status()
    return r.json()["sha"]


def hf_tree(revision, folder):
    """{relative_path: entry} of every file under folder at that revision (follows pagination)."""
    url, files = f"{HF_API}/tree/{revision}/{folder}?recursive=true", {}
    while url:
        r = requests.get(url, headers=HF_HEADERS, timeout=60)
        r.raise_for_status()
        files.update({e["path"]: e for e in r.json() if e["type"] == "file"})
        url = r.links.get("next", {}).get("url")
    return files


def hf_get(revision, path):
    r = requests.get(f"{HF_FILES}/{revision}/{path}", headers=HF_HEADERS, timeout=120)
    r.raise_for_status()
    return r.content


def same_bytes(entry, data):
    lfs = entry.get("lfs") or {}
    return lfs.get("oid") == sha256(data) if lfs else entry.get("oid") == git_blob_sha1(data)


def pull_from_crawler():
    """Read the crawler's running-season files at one pinned revision and write them where stages 1-3 read."""
    revision = hf_revision()
    tree = hf_tree(revision, CRAWLER_DIR)
    used = []

    def get(name):
        path = f"{CRAWLER_DIR}/{name}"
        data = hf_get(revision, path)
        used.append({"relative_path": path, "content_sha256": sha256(data), "bytes": len(data)})
        return data

    origin = f"crawler {revision[:7]}"
    write_football_data(get(f"football_data_raw_{SEASON_CODE}.csv"), origin)
    if "understat" in DISABLED_SOURCES:
        print("  understat: disabled in config/data_contract.json (disabled_sources), not downloaded")
    else:
        write_understat(json.loads(get(f"understat_raw_{SEASON_DIR_LABEL}.json"))["dates"], origin)
    fpl_fixtures_json, fpl_bootstrap = json.loads(get("fpl_fixtures_latest.json")), json.loads(get("fpl_bootstrap_latest.json"))
    write_fpl(fpl_fixtures_json, fpl_bootstrap["teams"], origin)
    try:   # the crawler does not publish per-player gameweek data yet (L2): read it from the FPL API
        write_fpl_players(fpl_fixtures_json, fpl_bootstrap, f"{origin} + FPL live API")
    except Exception as e:
        print(f"  fpl players: FPL live API failed ({str(e)[:80]}); local {FPL_PLAYERS_FILE.name} kept")
    if f"{CRAWLER_DIR}/fpl_upcoming_window.json" in tree:      # written by crawlers from 03/12/2026 on
        FPL_WINDOW_FILE.write_bytes(get("fpl_upcoming_window.json"))
    elif FPL_WINDOW_FILE.exists():
        FPL_WINDOW_FILE.unlink()                               # never compare with a window of another revision
    finished = write_fotmob_fixtures(json.loads(get(f"fotmob_fixtures_{SEASON_DIR_LABEL}.json")), origin)
    if f"{CRAWLER_DIR}/matches/missing_player/all.json" in tree:     # published by the crawler from 03/12/2026
        write_missing_players(json.loads(get("matches/missing_player/all.json")), origin)

    # match details: every file the crawler published (its fixtures snapshot may lag behind its details, e.g. a
    # backfill commit); the crawler's file wins whenever it has the match (replaces any API copy)
    prefix, saved = f"{CRAWLER_DIR}/matches/fotmob/", 0
    published = sorted(p for p in tree if p.startswith(prefix) and p.endswith(".json"))
    missing = [m["id"] for m in finished if f"{prefix}{m['id']}.json" not in tree]
    for path in published:
        local = integrate.FOTMOB_NEW_DIR / path[len(prefix):]
        if local.exists() and same_bytes(tree[path], local.read_bytes()):
            used.append({"relative_path": path, "content_sha256": sha256(local.read_bytes()),
                         "bytes": local.stat().st_size})
            continue
        saved += save_fotmob_detail(local.stem, get(path[len(CRAWLER_DIR) + 1:]))
    print(f"  fotmob ({origin}): {len(finished)} finished in the fixtures snapshot, {len(published)} match files "
          f"published, {saved} updated"
          + (f", not crawled yet: {missing}" if missing else ""))
    return revision, used


# ---------------------------------------------------------------- 1c. fallback origin: the source APIs (--from-api)
def pull_from_api():
    """Same files, straight from the source APIs - only when the crawler output is not available.
    Every source is independent: one failing source (e.g. Understat blocking requests) does not stop the others."""
    failed = []

    def source(name, fn):
        try:
            fn()
        except Exception as e:                                   # keep this source's local raw file
            failed.append(name)
            print(f"  {name} (api): failed ({str(e)[:80]}); local raw file kept")

    def football_data():
        r = requests.get(f"https://www.football-data.co.uk/mmz4281/{SEASON_CODE}/E0.csv", headers=UA, timeout=30)
        r.raise_for_status()
        write_football_data(r.content, "api")

    def understat():
        r = requests.get(f"https://understat.com/getLeagueData/EPL/{LAST_SEASON}", timeout=30,
                         headers={**UA, "X-Requested-With": "XMLHttpRequest",
                                  "Referer": f"https://understat.com/league/EPL/{LAST_SEASON}"})
        r.raise_for_status()
        write_understat(r.json()["dates"], "api")

    def fpl():
        fixtures = requests.get(f"{FPL_API_ROOT}/fixtures/", headers=UA, timeout=30).json()
        bootstrap = requests.get(f"{FPL_API_ROOT}/bootstrap-static/", headers=UA, timeout=30).json()
        write_fpl(fixtures, bootstrap["teams"], "api")
        write_fpl_players(fixtures, bootstrap, "api")

    source("football-data", football_data)
    if "understat" in DISABLED_SOURCES:
        print("  understat: disabled in config/data_contract.json (disabled_sources), not downloaded")
    else:
        source("understat", understat)
    source("fpl", fpl)
    source("fotmob", fotmob_from_api)
    return failed


def fotmob_from_api():
    r = requests.get(f"{FM_API}/leagues", params={"id": 47, "season": f"{LAST_SEASON}/{LAST_SEASON + 1}"},
                     headers=UA, timeout=30)
    r.raise_for_status()
    finished = write_fotmob_fixtures(r.json(), "api")
    known = integrate.read_fotmob_details()
    have_stats = set(known.fm_match_id[known.home_possession.notna()].astype(int))
    saved = 0
    for m in finished:
        if int(m["id"]) in have_stats:
            continue
        d = requests.get(f"{FM_API}/matchDetails", params={"matchId": m["id"]}, headers=UA, timeout=30)
        saved += d.ok and save_fotmob_detail(m["id"], d.content)
        time.sleep(0.5)
    print(f"  fotmob (api): {len(finished)} finished matches, {saved} new match details saved")


# ---------------------------------------------------------------- 1d. lineage: which bytes were used
def historical_raw_files():
    """Raw files stages 1-3 read that stage 4 never changes (identical to raw_data/ on HF)."""
    fd = [RAW_DIR / "football_data_co_uk" / f"football_data_raw_{y % 100:02d}{(y + 1) % 100:02d}.csv"
          for y in range(FIRST_SEASON, LAST_SEASON)]
    return fd + [RAW_DIR / "transfermarkt" / "tfm_games_full.csv.gz", integrate.FOTMOB_ARCHIVE]


def write_source_manifest(revision, crawler_used):
    """Record exactly which published bytes produced data/clean - joinable with Raw Storage
    (raw.snapshot_runs.hf_revision -> raw.file_observations.relative_path -> raw.raw_files.content_sha256)."""
    raw_tree = hf_tree(revision, "raw_data")
    historical = []
    for local in historical_raw_files():
        data = local.read_bytes()
        rel = "raw_data/" + local.relative_to(RAW_DIR).as_posix()
        historical.append({"relative_path": rel, "content_sha256": sha256(data), "bytes": len(data),
                           "same_as_hf": rel in raw_tree and same_bytes(raw_tree[rel], data)})
    # past seasons of the Understat CSV come from raw_data/ on HF, the running season from the crawler
    us_rel = "raw_data/" + US_FILE.relative_to(RAW_DIR).as_posix()
    hf_us = pd.read_csv(io.BytesIO(hf_get(revision, us_rel)))
    local_us = pd.read_csv(US_FILE)
    past = lambda d: d[d.season != SEASON_DIR_LABEL].sort_values("understat_id").reset_index(drop=True)
    historical.append({"relative_path": us_rel, "content_sha256": sha256(US_FILE.read_bytes()),
                       "bytes": US_FILE.stat().st_size, "note": f"past seasons from HF, {SEASON_DIR_LABEL} from "
                       f"{CRAWLER_DIR}/understat_raw_{SEASON_DIR_LABEL}.json",
                       "same_as_hf": past(hf_us).astype(str).equals(past(local_us).astype(str))})
    manifest = {"repo_id": HF_REPO, "hf_revision": revision, "created_at": datetime.now(timezone.utc).isoformat(),
                "raw_storage_join": "raw.snapshot_runs(repo_id, hf_revision) -> raw.file_observations"
                                    "(snapshot_id, relative_path) -> raw.raw_files(content_sha256)",
                "historical_raw_data": historical, "crawler_files": sorted(crawler_used,
                                                                           key=lambda e: e["relative_path"])}
    SOURCE_MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    bad = [h["relative_path"] for h in historical if not h["same_as_hf"]]
    print(f"  manifest: revision {revision[:7]}, {len(historical)} historical files "
          f"({'all identical to HF' if not bad else f'DIFFERENT from HF: {bad}'}), {len(crawler_used)} crawler files")


def pull_raw(from_api=False):
    """Returns the HF revision the raw files correspond to (None when pulled from the APIs)."""
    try:
        if from_api:
            pull_from_api()
            return None
        revision, used = pull_from_crawler()
        write_source_manifest(revision, used)
        return revision
    except Exception as e:  # keep going with the raw files already on disk
        print(f"  download failed ({e}); using the local raw files")
        return None


# ---------------------------------------------------------------- 3. matches.csv
def fpl_fixtures():
    fx = pd.read_csv(FPL_FIXTURES_FILE)
    teams = pd.read_csv(FPL_TEAMS_FILE)
    mapping = pd.read_csv(integrate.MASTER_DIR / "club_mapping.csv")
    name_to_id = dict(zip(mapping.name_fpl, mapping.club_id))
    team_id = dict(zip(teams.id, teams.name.map(name_to_id)))
    unknown = sorted(set(teams.name[teams.name.map(name_to_id).isna()]))
    if unknown:
        raise ValueError(f"FPL team names without club_id - fix name_fpl in club_mapping.csv: {unknown}")
    kickoff_utc = pd.to_datetime(fx.kickoff_time, utc=True)  # empty when postponed without a new date
    kickoff = kickoff_utc.dt.tz_convert("Europe/London")
    return pd.DataFrame({
        "gameweek": fx.event.astype("Int64"),  # empty when postponed without a new gameweek
        "home_club_id": fx.team_h.map(team_id), "away_club_id": fx.team_a.map(team_id),
        "kickoff_utc": kickoff_utc,
        "date": kickoff.dt.strftime("%Y-%m-%d"), "kickoff_time": kickoff.dt.strftime("%H:%M"),
    })


def base_row(home, away):
    names = normalize.team_names()
    return {"match_id": f"EPL_{LAST_SEASON}_{LAST_SEASON + 1}_{home}_{away}", "league": normalize.LEAGUE,
            "league_code": "E0", "season": CURRENT_SEASON, "season_start_year": LAST_SEASON,
            "home_club_id": home, "home_team": names[home], "away_club_id": away, "away_team": names[away],
            "season_complete": False, "attendance_imputed": False}


def result_fields(hg, ag):
    hg, ag = int(hg), int(ag)
    return {"home_goals": hg, "away_goals": ag, "score": f"{hg}-{ag}",
            "result": "H" if hg > ag else "A" if hg < ag else "D", "status": "played", "provisional": True}


def provisional_results(played_ids):
    """Played matches of the current season not yet in football-data: score + xG from Understat
    (FotMob score when Understat does not have it yet) + FotMob match stats."""
    maps = integrate.load_club_mapping()
    us = pd.read_csv(US_FILE)
    us = us[(us.season == SEASON_DIR_LABEL) & us.is_result.astype(str).eq("True")]
    fm = integrate.load_fotmob(maps["fotmob"])
    fm = {(r.home_club_id, r.away_club_id): r for r in fm[fm.season == CURRENT_SEASON].itertuples()}
    rows = {}
    for r in us.itertuples():
        row = base_row(maps["understat"][r.home_team], maps["understat"][r.away_team])
        if row["match_id"] in played_ids:
            continue
        kickoff = pd.Timestamp(r.datetime, tz="UTC").tz_convert("Europe/London")  # Understat is UTC
        row.update({"date": kickoff.strftime("%Y-%m-%d"), "kickoff_time": kickoff.strftime("%H:%M"),
                    **result_fields(r.home_goals, r.away_goals),
                    "home_xg": r.home_xg, "away_xg": r.away_xg, "source_flags": "US"})
        rows[(row["home_club_id"], row["away_club_id"])] = row
    for key, r in fm.items():
        row = rows.get(key) or base_row(*key)
        if row["match_id"] in played_ids:
            continue
        if key not in rows:  # result known to FotMob only
            row.update({"date": r.fm_date.strftime("%Y-%m-%d"), "kickoff_time": r.fm_kickoff_time,
                        **result_fields(r.fm_home_goals, r.fm_away_goals), "source_flags": ""})
        row.update({c: getattr(r, c) for c in integrate.FM_COLUMNS + ["fm_match_id"]})
        row["source_flags"] = "+".join(filter(None, [row["source_flags"], "FM"]))
        rows[key] = row
    return pd.DataFrame(list(rows.values()))


def upcoming_window(first_kickoff, now):
    """first_kickoff: gameweek -> first kick-off (UTC). Returns (focus gameweek, window gameweeks, next shift time).

    focus  = latest gameweek whose first kick-off minus WINDOW_SHIFT_LEAD is already past (before the season: the
             first gameweek); window = focus .. focus + UPCOMING_ROUNDS - 1. The window therefore moves one gameweek
             forward exactly WINDOW_SHIFT_LEAD before the next gameweek starts. Pure function, unit-tested.
    """
    first_kickoff = first_kickoff.sort_index()
    if first_kickoff.empty:
        return None, [], None
    shifted = first_kickoff[first_kickoff - WINDOW_SHIFT_LEAD <= now]
    focus = int(shifted.index.max()) if len(shifted) else int(first_kickoff.index.min())
    rounds = [int(g) for g in first_kickoff.index if g >= focus][:UPCOMING_ROUNDS]
    later = first_kickoff[first_kickoff.index > focus]
    next_shift = later.iloc[0] - WINDOW_SHIFT_LEAD if len(later) else None
    return focus, rounds, next_shift


def upcoming_matches(fixtures, played_ids, now):
    fixtures = fixtures.assign(match_id=[base_row(h, a)["match_id"]
                                         for h, a in zip(fixtures.home_club_id, fixtures.away_club_id)])
    first_kickoff = fixtures.dropna(subset=["gameweek", "kickoff_utc"]).groupby("gameweek").kickoff_utc.min()
    started = first_kickoff[first_kickoff <= now]
    current_gw = int(started.index.max()) if len(started) else 0          # round in progress (for the log)
    focus, rounds, next_shift = upcoming_window(first_kickoff, now)

    unplayed = fixtures[~fixtures.match_id.isin(played_ids)]
    postponed = (unplayed.gameweek.isna() | unplayed.kickoff_utc.isna() | (unplayed.gameweek < current_gw)
                 | (unplayed.kickoff_utc < now - POSTPONED_GRACE))  # kicked off > 1 day ago, still no result
    # every unplayed match of a gameweek before the window is kept too (rescheduled later, or still to come)
    keep = postponed | unplayed.gameweek.isin(rounds) | (unplayed.gameweek < (focus or 0))
    rows = []
    for (_, r), is_postponed in zip(unplayed[keep].iterrows(), postponed[keep]):
        row = base_row(r.home_club_id, r.away_club_id)
        row.update({"date": r.date, "kickoff_time": r.kickoff_time, "status": "upcoming",
                    "postponed": bool(is_postponed), "provisional": False, "source_flags": "FPL"})
        rows.append(row)
    window = {"current_gameweek": current_gw, "focus_gameweek": focus, "window_rounds": rounds,
              "next_shift_at": next_shift.strftime("%Y-%m-%d %H:%M UTC") if next_shift is not None else None}
    return pd.DataFrame(rows), window


def crawler_window():
    """Gameweeks of the crawler's own window at the pinned revision (None when the crawler did not write one)."""
    if not FPL_WINDOW_FILE.exists():
        return None
    w = json.loads(FPL_WINDOW_FILE.read_text(encoding="utf-8"))
    return {"rounds": w.get("rounds", []), "generated_at": w.get("generated_at")}


def update_matches(now, rebuild=False):
    cleaned = pd.read_csv(OUT_DIR / "cleaned.csv", low_memory=False).assign(provisional=False, postponed=False)
    columns = list(cleaned.columns) + ["gameweek"]

    old = pd.read_csv(MATCHES_FILE, low_memory=False) if MATCHES_FILE.exists() and not rebuild \
        else pd.DataFrame(columns=columns)
    removed_upcoming = old[old.status == "upcoming"]
    kept = old[(old.status == "played") & ~old.provisional.astype(bool)]  # final rows are never dropped
    # ... but a final row still in cleaned.csv is replaced by it, so new sources / columns and cleaning rules
    # (cells deliberately blanked) reach it; the old row is kept only if the match left the raw data
    kept = pd.concat([cleaned[cleaned.match_id.isin(kept.match_id)], kept[~kept.match_id.isin(cleaned.match_id)]],
                     ignore_index=True)
    replaced_provisional = old[(old.status == "played") & old.provisional.astype(bool)]

    new_played = cleaned[~cleaned.match_id.isin(kept.match_id)]                 # de-duplication by match_id
    played_ids = set(kept.match_id) | set(new_played.match_id)
    provisional = provisional_results(played_ids)
    played_ids |= set(provisional.match_id) if len(provisional) else set()

    fixtures = fpl_fixtures()
    upcoming, window = upcoming_matches(fixtures, played_ids, now)

    out = pd.concat([kept, new_played, provisional, upcoming], ignore_index=True).reindex(columns=columns)
    out["postponed"] = out.postponed.fillna(False).astype(bool)
    gw_map = dict(zip([base_row(h, a)["match_id"] for h, a in zip(fixtures.home_club_id, fixtures.away_club_id)],
                      fixtures.gameweek))
    current = out.season == CURRENT_SEASON
    out.loc[current, "gameweek"] = out.loc[current, "match_id"].map(gw_map)
    out["gameweek"] = out.gameweek.astype("Int64")
    for c in list(clean.RANGES) + clean.LEGACY_COLUMNS:
        if c not in clean.FLOAT_COLUMNS:
            out[c] = pd.to_numeric(out[c], errors="coerce").round().astype("Int64")
    out["fm_match_id"] = pd.to_numeric(out.fm_match_id, errors="coerce").astype("Int64")
    out = out.sort_values(["season", "date", "kickoff_time", "home_club_id"], na_position="first",
                          kind="stable").reset_index(drop=True)
    out.to_csv(MATCHES_FILE, index=False)

    added_final = new_played[new_played.season == CURRENT_SEASON] if len(old) else new_played.iloc[0:0]
    summary = {
        "run_at": now.strftime("%Y-%m-%d %H:%M UTC"),
        "removed_upcoming": len(removed_upcoming),
        "added_played": len(new_played) if len(old) else 0,
        "replaced_provisional": int(replaced_provisional.match_id.isin(new_played.match_id).sum()),
        "provisional": len(provisional),
        "current_gameweek": window["current_gameweek"], "focus_gameweek": window["focus_gameweek"],
        "window_rounds": " ".join(map(str, window["window_rounds"])), "next_window_shift": window["next_shift_at"],
        "crawler_window_rounds": " ".join(map(str, (crawler_window() or {}).get("rounds", []))) or None,
        "upcoming": len(upcoming),
        "postponed": int(upcoming.postponed.sum()) if len(upcoming) else 0,
        "rows_total": len(out),
    }
    return out, summary, removed_upcoming, added_final, provisional, upcoming


def main():
    rebuild, offline, from_api = "--rebuild" in sys.argv, "--offline" in sys.argv, "--from-api" in sys.argv
    now = pd.Timestamp(sys.argv[sys.argv.index("--now") + 1], tz="UTC") if "--now" in sys.argv \
        else pd.Timestamp(datetime.now(timezone.utc))
    print("1/4 Offline: using raw files on disk" if offline else
          f"1/4 Pulling new raw data from {'the source APIs' if from_api else f'the crawler output ({HF_REPO})'} ...")
    revision = None
    if not offline:
        revision = pull_raw(from_api)
    elif SOURCE_MANIFEST.exists():  # raw files on disk are still those of the last pinned revision
        revision = json.loads(SOURCE_MANIFEST.read_text(encoding="utf-8"))["hf_revision"]
    print("2/4 Rebuilding stages 1-3 ...")
    integrate.main()
    normalize.main()
    clean.main()
    print("3/4 Updating matches.csv ...")
    out, s, _, added, provisional, upcoming = update_matches(now, rebuild)
    s["raw_origin"] = "api" if from_api and not offline else "crawler (HF)"
    s["hf_revision"] = revision
    log = pd.read_csv(UPDATE_LOG) if UPDATE_LOG.exists() else pd.DataFrame()
    pd.concat([log, pd.DataFrame([s])], ignore_index=True).to_csv(UPDATE_LOG, index=False)  # new columns stay aligned
    print("4/4 Done.\n")

    show = ["date", "kickoff_time", "home_team", "away_team", "score"]
    print(f"matches.csv: {s['rows_total']} rows ({(out.status == 'played').sum()} played, "
          f"{(out.status == 'upcoming').sum()} upcoming)")
    print(f"removed old upcoming : {s['removed_upcoming']}")
    print(f"added played (final) : {s['added_played']}" + (f"\n{added[show].to_string(index=False)}" if len(added) else ""))
    print(f"provisional (Understat, waiting for football-data): {s['provisional']}"
          + (f"\n{provisional[show].to_string(index=False)}" if len(provisional) else ""))
    print(f"round in progress = gameweek {s['current_gameweek']}; upcoming window = gameweeks {s['window_rounds']} "
          f"({UPCOMING_ROUNDS} rounds, next shift {s['next_window_shift']} = {WINDOW_SHIFT_LEAD.days} days before the "
          f"next round)")
    if s["crawler_window_rounds"] and s["crawler_window_rounds"] != s["window_rounds"]:
        print(f"  note: the crawler's window at this revision was gameweeks {s['crawler_window_rounds']} "
              f"(computed at its own run time; differs only across a shift boundary)")
    print(f"upcoming: {s['upcoming']} matches ({s['postponed']} postponed)"
          + (f"\n{upcoming[show[:4] + ['postponed']].to_string(index=False)}" if len(upcoming) else ""))


if __name__ == "__main__":
    main()
