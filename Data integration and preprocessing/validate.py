
import json
import re
import sys

import numpy as np
import pandas as pd

from clean import RANGES
from integrate import CURRENT_SEASON, EXTRA_MAPPING, MASTER_DIR, OUT_DIR

KNOWN_INCOMPLETE = {"2003/04", "2004/05"}  # football-data raw files have 335 matches


def run_checks(m, f, feat_report):
    checks, warnings = {}, []

    def check(name, ok, detail=""):
        checks[name] = {"passed": bool(ok), "detail": detail}

    played, upcoming = m[m.status == "played"], m[m.status == "upcoming"]
    club_ids = set(pd.read_csv(MASTER_DIR / "club_mapping.csv").club_id) | set(pd.read_csv(EXTRA_MAPPING).club_id)

    # ---- matches.csv: keys and identifiers
    check("match_id unique", m.match_id.is_unique, f"{m.match_id.duplicated().sum()} duplicates")
    dup_key = m.duplicated(["season", "home_club_id", "away_club_id"]).sum()
    check("(season, home, away) unique", dup_key == 0, f"{dup_key} duplicates")
    check("home team != away team", (m.home_club_id != m.away_club_id).all())
    unknown = sorted((set(m.home_club_id) | set(m.away_club_id)) - club_ids)
    check("club_id known in club mappings", not unknown, str(unknown))
    check("team names filled", m.home_team.notna().all() and m.away_team.notna().all())
    check("league = Premier League", m.league.eq("Premier League").all())

    # ---- formats
    check("date is YYYY-MM-DD", m.date.astype(str).str.fullmatch(r"\d{4}-\d{2}-\d{2}").all())
    k = m.kickoff_time.dropna().astype(str)
    check("kickoff_time is HH:MM", k.str.fullmatch(r"\d{2}:\d{2}").all())
    check("status in {played, upcoming}", m.status.isin(["played", "upcoming"]).all())

    # ---- scores and results
    check("played matches have a score", played.home_goals.notna().all() and played.away_goals.notna().all())
    calc = np.where(played.home_goals > played.away_goals, "H",
                    np.where(played.home_goals < played.away_goals, "A", "D"))
    check("result matches the score", (played.result == calc).all(), f"{(played.result != calc).sum()} wrong")
    goals_text = played.home_goals.astype("Int64").astype(str) + "-" + played.away_goals.astype("Int64").astype(str)
    check("score text matches goals", (played.score == goals_text).all(), f"{(played.score != goals_text).sum()} wrong")
    ht = played.dropna(subset=["ht_home_goals", "ht_away_goals"])
    check("half-time goals <= full-time goals",
          ((ht.ht_home_goals <= ht.home_goals) & (ht.ht_away_goals <= ht.away_goals)).all())
    check("upcoming matches have no score", upcoming.home_goals.isna().all() and upcoming.result.isna().all())
    for col, (lo, hi) in RANGES.items():
        v = pd.to_numeric(m[col], errors="coerce").dropna()
        check(f"{col} in [{lo}, {hi}]", v.between(lo, hi).all(), f"min {v.min()}, max {v.max()}")
    odds = m[[c for c in m.columns if c.endswith("_odds")]]
    check("odds > 1", (odds.dropna(how="all") > 1).where(odds.notna(), True).all().all())
    poss = (m.home_possession + m.away_possession).dropna()
    check("FotMob possession home + away = 100 +- 2", poss.between(98, 102).all(), f"min {poss.min()}, max {poss.max()}")
    # matches of the last freshness window may still be waiting for FotMob: that is a source delay, tracked by
    # source_freshness.json (readiness Q6), not a join error; anything older must be joined
    contract_file = OUT_DIR.parents[1] / "config" / "data_contract.json"
    max_lag = json.loads(contract_file.read_text(encoding="utf-8")).get("freshness_max_lag_days", 7) \
        if contract_file.exists() else 7
    fm_seasons = played[played.season.between("2011/12", CURRENT_SEASON)]
    recent = pd.to_datetime(fm_seasons.date) > pd.to_datetime(played.date).max() - pd.Timedelta(days=max_lag)
    waiting = fm_seasons[recent & fm_seasons.fm_match_id.isna()]
    check(f"FotMob joined for every match since 2011/12 (except the last {max_lag} days)",
          fm_seasons[~recent].fm_match_id.notna().all(), f"{fm_seasons[~recent].fm_match_id.isna().sum()} without FotMob")
    if len(waiting):
        warnings.append(f"{len(waiting)} matches of the last {max_lag} days still without FotMob "
                        f"({waiting.date.min()} – {waiting.date.max()}): source delay, see source_freshness.json")
    manifest_file = OUT_DIR / "source_manifest.json"
    check("source_manifest.json exists (raw files pinned to a HF revision)", manifest_file.exists())
    if manifest_file.exists():
        man = json.loads(manifest_file.read_text(encoding="utf-8"))
        check("HF revision is a 40-hex commit", re.fullmatch(r"[0-9a-f]{40}", man.get("hf_revision") or "") is not None,
              str(man.get("hf_revision")))
        diff = [h["relative_path"] for h in man["historical_raw_data"] if not h["same_as_hf"]]
        check("historical raw files identical to raw_data/ on HF (= Raw Storage)", not diff, str(diff))
        check("running season read from the crawler output", len(man["crawler_files"]) > 0,
              f"{len(man['crawler_files'])} files")
    mism = pd.read_csv(OUT_DIR / "mismatches.csv")
    check("no score / date conflicts between sources", mism.empty, str(mism.groupby(["source", "issue"]).size()
                                                                       .to_dict()) if len(mism) else "")

    # ---- season structure
    for season, g in played.groupby("season"):
        teams = pd.concat([g.home_club_id, g.away_club_id])
        n_teams, n, per_team = teams.nunique(), len(g), teams.value_counts()
        if season == CURRENT_SEASON:
            continue
        ok = n_teams == 20 and n == 380 and (per_team == 38).all()
        if not ok and season in KNOWN_INCOMPLETE:
            warnings.append(f"{season}: {n} matches (known gap in the raw source)")
        else:
            check(f"{season}: 20 teams, 380 matches, 38 per team", ok,
                  f"{n_teams} teams, {n} matches")
    cur = m[m.season == CURRENT_SEASON]
    check("current season: each pair at most once per venue", not cur.duplicated(["home_club_id", "away_club_id"]).any())
    check("provisional / upcoming rows only in the current season",
          m[(m.status == "upcoming") | m.provisional.astype(bool)].season.eq(CURRENT_SEASON).all())
    if len(upcoming) == 0:
        warnings.append("no upcoming match (between rounds and none postponed)")

    # ---- features.csv
    check("features.csv has the same matches as matches.csv",
          set(f.match_id) == set(m.match_id) and len(f) == len(m))
    check("leakage self-check passed", feat_report.get("leakage_check_passed", False),
          str(feat_report.get("leakage_check_dates")))
    fu = f[f.status == "upcoming"]
    check("features: upcoming rows have no target", fu[["home_goals", "away_goals", "result"]].isna().all().all())
    check("features: upcoming rows have Elo", fu.home_elo.notna().all() and fu.away_elo.notna().all())
    check("elo_home_win_prob in [0, 1]", f.elo_home_win_prob.between(0, 1).all())
    probs = f[["odds_home_prob", "odds_draw_prob", "odds_away_prob"]].dropna()
    check("odds probabilities sum to 1", np.allclose(probs.sum(axis=1), 1))
    for side in ["home", "away"]:
        across = f[f"{side}_rest_days"].notna() & f[f"{side}_played"].eq(0)
        check(f"{side}_rest_days only between matches of the same season", not across.any(),
              f"{int(across.sum())} first-of-season rows with a value")
    pos = pd.concat([f.home_position, f.away_position]).dropna()
    check("league position in [1, 20]", pos.between(1, 20).all())
    # history behind the form averages (asked for by the EDA report)
    for side in ["home", "away"]:
        n, nxg, nfm = f[f"{side}_window_n5"], f[f"{side}_xg_n5"], f[f"{side}_fm_n5"]
        check(f"{side}_window_n5 in [0, 5], xg_n5 / fm_n5 <= window_n5",
              n.between(0, 5).all() and (nxg <= n).all() and (nfm <= n).all())
        check(f"{side}_xg5 is empty exactly when {side}_xg_n5 = 0", (f[f"{side}_xg5"].isna() == nxg.eq(0)).all())
        check(f"{side}_points5 is empty exactly when {side}_window_n5 = 0",
              (f[f"{side}_points5"].isna() == n.eq(0)).all())
        check(f"{side}_form_age_days >= 0", f[f"{side}_form_age_days"].dropna().ge(0).all())
    promoted = pd.concat([f[["season", "home_club_id", "home_promoted"]].set_axis(["season", "club", "p"], axis=1),
                          f[["season", "away_club_id", "away_promoted"]].set_axis(["season", "club", "p"], axis=1)])
    per_season = promoted[promoted.p.eq(1)].groupby("season").club.nunique()
    later = sorted(f.season.unique())[1:]
    check("3 promoted clubs in every season after the first", per_season.reindex(later, fill_value=0).eq(3).all(),
          str(per_season[per_season != 3].to_dict()))
    check("league_home_adv380 in [-1, 1]", f.league_home_adv380.dropna().between(-1, 1).all())
    return checks, warnings


def main():
    m = pd.read_csv(OUT_DIR / "matches.csv", low_memory=False)
    f = pd.read_csv(OUT_DIR / "features.csv", low_memory=False)
    with open(OUT_DIR / "features_report.json", encoding="utf-8") as fh:
        feat_report = json.load(fh)

    checks, warnings = run_checks(m, f, feat_report)
    failed = [k for k, v in checks.items() if not v["passed"]]
    report = {"checks": len(checks), "passed": len(checks) - len(failed), "failed": failed,
              "warnings": warnings, "details": checks}
    with open(OUT_DIR / "qa_report.json", "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2, default=str)

    print(f"QA: {report['passed']}/{report['checks']} checks passed")
    for w in warnings:
        print(f"  warning: {w}")
    for k in failed:
        print(f"  FAILED : {k} ({checks[k]['detail']})")
    return not failed


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
