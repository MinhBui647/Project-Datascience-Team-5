"""Module 4c. Chiến thuật - best available XI, replacements for absent players, formation for the opponent.

Three parts, each checked on data before it is used:

1. Player OVR (40-99). Per 90 minutes: FPL points and BPS (bonus points system: every action of the match), over the
   player's EARLIER matches of the season + half weight of his previous season, shrunk towards the 25th percentile of
   his position when he has few minutes (an unknown player is not assumed average). OVR = 40 + 59 x percentile within
   the position (reference: the train seasons). Check: does the OVR difference of the two starting XIs explain goal
   difference beyond the Elo difference? (fit on 2023/24, test from test_from).

2. Formation stance vs opponent. 13 seasons of real formations (Transfermarkt, matches.csv): each team-match gets a
   stance (tấn công / cân bằng / phòng ngự) and an opponent class from the Elo gap (mạnh hơn / ngang tầm / yếu hơn).
   Points above what the Elo gap predicts are compared per (opponent class, stance) with a cluster bootstrap CI.
   The policy follows the data where the difference is clear, else the football rule asked by the product owner
   (strong -> rather not attacking, equal -> rather balanced, weak -> rather attacking), labelled as such. It is a
   recommendation, never a ban: a recommended shape is taken only if it costs <= CHANGE_MARGIN team OVR.

3. Recommendation for every club's next match: absent players (player_availability.csv) removed, best replacement
   per position by OVR (goalkeeper: the coach's first choice from 4b, OVR is weak for keepers), team OVR of every formation; the formation changes when another shape of the recommended
   stance gives a higher team OVR (e.g. a striker is out and no striker of similar level: 4-3-3 -> 3-5-2).
"""
from __future__ import annotations

import re

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

from common import ModuleResult, metric_rows, next_elo, r2, season_start

NAME = "tactics"
POS = ["GK", "DEF", "MID", "FWD"]
PRIOR_MATCHES = 3                 # shrinkage strength (matches of 90 minutes)
PREV_SEASON_WEIGHT = 0.5
MIN_REF_MINUTES = 270
ELO_GAP = 75                      # |own - opponent| (home advantage included) beyond which the opponent is not "ngang tầm"
HOME_ADV = 65
CHANGE_MARGIN = 1.0               # team OVR points: absences must cost more, a recommended stance may cost at most this
SHAPES = {(4, 3, 3): ("4-3-3", "tấn công"), (3, 4, 3): ("3-4-3", "tấn công"),
          (4, 4, 2): ("4-4-2", "cân bằng"), (3, 5, 2): ("3-5-2", "cân bằng"), (4, 5, 1): ("4-2-3-1", "cân bằng"),
          (5, 3, 2): ("5-3-2", "phòng ngự"), (5, 4, 1): ("5-4-1", "phòng ngự")}
# product rule, as a recommendation (never a ban): strong opponent -> rather not attacking, equal -> rather balanced,
# weak -> rather attacking. A recommended shape is taken only if it costs <= CHANGE_MARGIN team OVR.
RULE = {"mạnh hơn": ["phòng ngự", "cân bằng"], "ngang tầm": ["cân bằng"], "yếu hơn": ["tấn công"]}
STANCE_OF_LABEL = {"4-3-3 attacking": "tấn công", "4-3-3": "tấn công", "3-4-3": "tấn công", "4-2-4": "tấn công",
                   "3-4-3 diamond": "tấn công", "4-3-3 defending": "phòng ngự", "4-1-4-1": "phòng ngự",
                   "4-5-1": "phòng ngự", "5-4-1": "phòng ngự", "5-3-2": "phòng ngự", "5-2-1-2": "phòng ngự",
                   "5-2-3": "phòng ngự"}


# ---------------------------------------------------------------- 1. player OVR
def player_form(pm: pd.DataFrame) -> pd.DataFrame:
    """Per row: shrunk per-90 FPL points / BPS from the player's earlier matches (row itself excluded)."""
    d = pm.copy()
    d["date"] = pd.to_datetime(d.date)
    d = d.sort_values(["season", "element", "date"]).reset_index(drop=True)
    d["ss"] = season_start(d.season)
    for c in ["minutes", "total_points", "bps"]:
        d[c] = pd.to_numeric(d[c], errors="coerce").fillna(0)
    g = d.groupby(["season", "element"], sort=False)
    for c in ["minutes", "total_points", "bps"]:
        d[f"cum_{c}"] = g[c].transform(lambda x: x.shift(1).cumsum()).fillna(0)
    prev = d.groupby(["ss", "name"])[["minutes", "total_points", "bps"]].sum().add_prefix("prev_").reset_index()
    prev["ss"] += 1
    d = d.merge(prev, on=["ss", "name"], how="left").fillna({"prev_minutes": 0, "prev_total_points": 0, "prev_bps": 0})
    return d


def rates(d: pd.DataFrame, prior: dict) -> pd.DataFrame:
    w = PREV_SEASON_WEIGHT
    nine = (d.cum_minutes + w * d.prev_minutes) / 90
    out = {}
    for c in ["total_points", "bps"]:
        mu = d.position.map(prior[c])
        out[c] = (d[f"cum_{c}"] + w * d[f"prev_{c}"] + PRIOR_MATCHES * mu) / (nine + PRIOR_MATCHES)
    return pd.DataFrame(out, index=d.index).assign(minutes_seen=nine * 90)


class OVR:
    """Percentile of shrunk per-90 points and BPS within the position, on a frozen reference (train seasons)."""

    def fit(self, d: pd.DataFrame, seasons: list[int]):
        ref = d[d.ss.isin(seasons) & d.minutes.gt(0)]
        tot = ref.groupby(["position", "season", "element"])[["minutes", "total_points", "bps"]].sum().reset_index()
        tot = tot[tot.minutes >= MIN_REF_MINUTES]
        self.prior, self.ref = {}, {}
        for c in ["total_points", "bps"]:
            tot[f"{c}_90"] = 90 * tot[c] / tot.minutes
            self.prior[c] = tot.groupby("position")[f"{c}_90"].quantile(0.25).to_dict()
            self.ref[c] = {p: np.sort(g[f"{c}_90"].to_numpy()) for p, g in tot.groupby("position")}
        self.n_reference = len(tot)
        return self

    def score(self, d: pd.DataFrame) -> pd.Series:
        r = rates(d, self.prior)
        pct = []
        for c in ["total_points", "bps"]:
            p = np.full(len(d), np.nan)
            for pos, ref in self.ref[c].items():
                k = d.position.eq(pos).to_numpy(dtype=bool, na_value=False)
                p[k] = np.searchsorted(ref, r[c].to_numpy()[k]) / max(len(ref), 1)
            pct.append(p)
        return pd.Series(40 + 59 * np.nanmean(pct, axis=0), index=d.index).round(1)


def xi_ovr_by_match(d: pd.DataFrame) -> pd.DataFrame:
    """Mean OVR of the 11 players who really started, per club-match (pre-match OVR)."""
    st = d[d.starts.eq(1)]
    g = st.groupby(["match_id", "club_id"]).agg(xi_ovr=("ovr", "mean"), n=("ovr", "size"))
    return g[g.n.eq(11)].reset_index()


def validate_ovr(d: pd.DataFrame, f: pd.DataFrame, fit_season: int, test_from: int) -> dict:
    xi = xi_ovr_by_match(d)
    m = f[f.status.eq("played")][["match_id", "ss", "home_club_id", "away_club_id", "elo_diff", "home_goals", "away_goals"]]
    m = m.merge(xi.rename(columns={"club_id": "home_club_id", "xi_ovr": "home_xi_ovr"}).drop(columns="n"),
                on=["match_id", "home_club_id"]) \
        .merge(xi.rename(columns={"club_id": "away_club_id", "xi_ovr": "away_xi_ovr"}).drop(columns="n"),
               on=["match_id", "away_club_id"])
    m["ovr_diff"], m["gd"] = m.home_xi_ovr - m.away_xi_ovr, m.home_goals - m.away_goals
    tr, te = m[m.ss.eq(fit_season)], m[m.ss >= test_from]
    a = LinearRegression().fit(tr[["elo_diff"]], tr.gd)
    b = LinearRegression().fit(tr[["elo_diff", "ovr_diff"]], tr.gd)
    res_gd = te.gd - a.predict(te[["elo_diff"]])
    res_ovr = te.ovr_diff - LinearRegression().fit(te[["elo_diff"]], te.ovr_diff).predict(te[["elo_diff"]])
    return {"r2_gd_elo_only": r2(te.gd, a.predict(te[["elo_diff"]])),
            "r2_gd_elo_plus_ovr": r2(te.gd, b.predict(te[["elo_diff", "ovr_diff"]])),
            "partial_corr_ovr_gd_given_elo": float(np.corrcoef(res_gd, res_ovr)[0, 1]),
            "goals_per_10_ovr": float(b.coef_[1] * 10), "n": len(te), "frame": m}


# ---------------------------------------------------------------- 2. stance vs opponent
def stance_of(label) -> str | None:
    if not isinstance(label, str) or not re.search(r"\d", label):
        return None
    s = label.strip().lower()
    if s in STANCE_OF_LABEL:
        return STANCE_OF_LABEL[s]
    nums = [int(x) for x in re.findall(r"\d", s.split()[0])]
    if nums[0] >= 5:
        return "phòng ngự"
    if nums[-1] >= 3:
        return "tấn công"
    return "cân bằng"


def opponent_class(gap: pd.Series) -> pd.Series:
    """gap = own Elo - opponent Elo, home advantage included."""
    return pd.Series(np.select([gap <= -ELO_GAP, gap >= ELO_GAP], ["mạnh hơn", "yếu hơn"], "ngang tầm"), index=gap.index)


def stance_analysis(m: pd.DataFrame, f: pd.DataFrame, B: int = 500, seed: int = 42):
    played = m[m.status.eq("played")].merge(f[["match_id", "home_elo", "away_elo"]], on="match_id")
    parts = []
    for side, opp, sign in (("home", "away", 1), ("away", "home", -1)):
        parts.append(pd.DataFrame({
            "season": played.season, "team": played[f"{side}_team"], "formation": played[f"{side}_formation"],
            "gap": played[f"{side}_elo"] - played[f"{opp}_elo"] + sign * HOME_ADV,
            "points": np.select([played[f"{side}_goals"] > played[f"{opp}_goals"],
                                 played[f"{side}_goals"] == played[f"{opp}_goals"]], [3, 1], 0)}))
    t = pd.concat(parts, ignore_index=True)
    t["stance"] = t.formation.map(stance_of)
    t = t.dropna(subset=["stance", "gap"])
    X = np.c_[t.gap, t.gap ** 2]
    t["expected"] = LinearRegression().fit(X, t.points).predict(X)
    t["above"] = t.points - t.expected
    t["opp_class"] = opponent_class(t.gap)
    t["cluster"] = t.season + "_" + t.team
    rng = np.random.default_rng(seed)
    rows = []
    for (cls, st), g in t.groupby(["opp_class", "stance"]):
        sums = g.groupby("cluster").above.agg(["sum", "size"])
        idx = rng.integers(0, len(sums), (B, len(sums)))
        boots = sums["sum"].to_numpy()[idx].sum(1) / sums["size"].to_numpy()[idx].sum(1)
        lo, hi = np.percentile(boots, [2.5, 97.5])
        rows.append({"opp_class": cls, "stance": st, "n": len(g), "points": g.points.mean(),
                     "expected": g.expected.mean(), "above_expected": g.above.mean(), "ci_low": lo, "ci_high": hi})
    table = pd.DataFrame(rows)
    policy = {}
    for cls, g in table.groupby("opp_class"):
        g = g[g.n >= 100].sort_values("above_expected", ascending=False)
        best, worst, rule = g.iloc[0], g.iloc[-1], RULE[cls]
        others = g.iloc[1:]
        if len(others) and best.ci_low > others.ci_high.max():          # CIs do not overlap: the data decides
            policy[cls] = {"prefer": [best.stance], "basis": "dữ liệu: khác biệt rõ (khoảng tin cậy 95% không chồng nhau)"}
        else:
            agree = best.stance in rule and worst.stance not in rule
            policy[cls] = {"prefer": rule, "basis": (
                f"quy tắc chuyên môn; dữ liệu 13 mùa cùng chiều (tốt nhất {best.stance} {best.above_expected:+.3f}, "
                f"kém nhất {worst.stance} {worst.above_expected:+.3f} điểm/trận so với kỳ vọng Elo) nhưng chưa đủ chắc"
                if agree else f"quy tắc chuyên môn; dữ liệu chưa ủng hộ (tốt nhất {best.stance}, kém nhất {worst.stance})")}
        policy[cls]["stance"] = "nên đá " + " / ".join(policy[cls]["prefer"])
    return table, policy, t


# ---------------------------------------------------------------- 3. recommendation
def best_xi(squad: pd.DataFrame, shape: tuple) -> pd.DataFrame | None:
    need = dict(zip(POS, (1, *shape)))
    picks = []
    for pos, k in need.items():
        # goalkeeper: FPL points of a keeper mostly measure the defence in front of him, so OVR is weak there ->
        # the coach's first choice (highest probability to start from 4b) when it is known
        key = "p_start" if pos == "GK" and "p_start" in squad and squad.p_start.notna().any() else "ovr"
        cand = squad[squad.position.eq(pos)].sort_values(key, ascending=False)
        if len(cand) < k:
            return None
        picks.append(cand.head(k))
    return pd.concat(picks)


def usual_shape(hist: pd.DataFrame) -> tuple:
    """Most frequent (DEF, MID, FWD) count of the club's starters over its last 5 matches, mapped to a known shape."""
    last = hist.sort_values("date").match_id.drop_duplicates().tail(5)
    st = hist[hist.match_id.isin(last) & hist.starts.eq(1)]
    shapes = st.groupby("match_id").position.apply(lambda p: (int((p == "DEF").sum()), int((p == "MID").sum()),
                                                              int((p == "FWD").sum())))
    common = shapes.value_counts().index[0] if len(shapes) else (4, 3, 3)
    return min(SHAPES, key=lambda s: sum(abs(a - b) for a, b in zip(s, common)))


def recommend(club: str, team: str, opp: str, is_home: bool, gap: float, squad: pd.DataFrame, hist: pd.DataFrame,
              policy: dict) -> dict:
    cls = opponent_class(pd.Series([gap])).iloc[0]
    target, prefer = policy[cls]["stance"], policy[cls]["prefer"]
    avail = squad[~squad.unavailable]
    usual = usual_shape(hist)
    options = {}
    for shp in SHAPES:
        xi = best_xi(avail, shp)
        if xi is not None:
            options[shp] = xi
    ovr = {s: round(float(x.ovr.mean()), 2) for s, x in options.items()}
    full = best_xi(squad, usual)
    full_ovr = float(full.ovr.mean()) if full is not None else np.nan
    weakened = usual in ovr and full is not None and ovr[usual] < round(full_ovr, 2) - 0.1   # absences cost >= 0.1
    best_all = max(ovr, key=ovr.get)
    # (1) absences: the coach's usual shape stays unless absences make it impossible, or weaken it so that another
    #     shape wins back >= CHANGE_MARGIN team OVR (OVR alone does not measure tactical fit)
    if usual not in options or (weakened and ovr[best_all] - ovr[usual] >= CHANGE_MARGIN):
        rec, reason = best_all, "absences"
    else:
        rec, reason = usual, "keep"
    # (2) opponent, a recommendation only: move to a recommended stance when it costs <= CHANGE_MARGIN team OVR
    pref = {s_: v for s_, v in ovr.items() if SHAPES[s_][1] in prefer}
    before_stance, pref_note = rec, ""
    if SHAPES[rec][1] not in prefer:
        not_advised = f"gặp đối thủ {cls} nên đá {' / '.join(prefer)} thay vì {SHAPES[rec][1]} ({SHAPES[rec][0]})"
        if pref:
            best_pref = max(pref, key=pref.get)
            if pref[best_pref] >= ovr[rec] - CHANGE_MARGIN:
                rec, reason = best_pref, ("stance" if reason == "keep" else "absences+stance")
            else:
                pref_note = (f"{not_advised}, nhưng sơ đồ {' / '.join(prefer)} tốt nhất ({SHAPES[best_pref][0]}) chỉ đạt "
                             f"OVR {pref[best_pref]:.1f} so với {ovr[rec]:.1f}: vẫn giữ {SHAPES[rec][0]}")
        else:
            short = " (chỉ còn " + str(int((avail.position == "FWD").sum())) + " tiền đạo" + (
                ", vắng " + ", ".join(squad[squad.unavailable & squad.position.eq("FWD")].name) if
                (squad.unavailable & squad.position.eq("FWD")).any() else "") + ")" if "tấn công" in prefer else ""
            pref_note = f"{not_advised}, nhưng không xếp được sơ đồ {' / '.join(prefer)} với cầu thủ hiện có{short}"
    now_usual = options.get(usual)
    outs, ins = [], []
    if full is not None and now_usual is not None:
        out_ids = set(full.element) - set(now_usual.element)
        in_ids = set(now_usual.element) - set(full.element)
        outs = [f"{r.name} ({r.position}, OVR {r.ovr:.0f}, {r.availability})" for r in full[full.element.isin(out_ids)].itertuples()]
        ins = [f"{r.name} ({r.position}, OVR {r.ovr:.0f})" for r in now_usual[now_usual.element.isin(in_ids)].itertuples()]
    why = [f"Đối thủ {opp} {cls} (chênh {gap:+.0f} Elo, đã tính sân) → {target}"]
    if outs:
        why.append(f"Vắng trong đội hình mạnh nhất: {', '.join(outs)}; người thay tốt nhất: {', '.join(ins) or 'không có'}")
    if rec != usual:
        d_ = [b - a for a, b in zip(usual, rec)]
        moves = ", ".join(f"{'thêm' if x > 0 else 'bớt'} {abs(x)} {n}" for x, n in zip(d_, ["hậu vệ", "tiền vệ", "tiền đạo"]) if x)
        causes = []
        if reason.startswith("absences"):
            causes.append(f"thiếu người, {SHAPES[usual][0]} chỉ còn OVR {ovr[usual]:.1f} (đủ người: {full_ovr:.1f})"
                          if usual in ovr else f"vắng người nên không đủ cầu thủ đúng vị trí để xếp {SHAPES[usual][0]}")
        if reason.endswith("stance"):
            causes.append(f"gặp đối thủ {cls} nên đá {' / '.join(prefer)} thay vì {SHAPES[before_stance][1]} "
                          f"({SHAPES[before_stance][0]}), và {SHAPES[rec][0]} "
                          + (f"còn tăng OVR đội {ovr[rec] - ovr[before_stance]:+.1f}" if ovr[rec] >= ovr[before_stance]
                             else f"chỉ làm OVR đội giảm {ovr[before_stance] - ovr[rec]:.1f} (≤ {CHANGE_MARGIN})"))
        why.append(f"Đổi {SHAPES[usual][0]} → {SHAPES[rec][0]} ({moves}) vì {'; '.join(causes)}; OVR đội {ovr[rec]:.1f}")
    else:
        why.append(f"Giữ {SHAPES[usual][0]} (sơ đồ quen dùng): OVR đội {ovr[usual]:.1f}"
                   + (f", đủ người {full_ovr:.1f}" if weakened else ""))
    if pref_note:
        why.append(pref_note)
    xi = options[rec].sort_values(["position", "ovr"], key=lambda s: s.map({p: i for i, p in enumerate(POS)}) if s.name == "position" else -s)
    return {"club_id": club, "team": team, "opponent": opp, "home": is_home, "elo_gap": round(gap, 1),
            "opponent_class": cls, "recommended_stance": target, "stance_basis": policy[cls]["basis"],
            "usual_formation": SHAPES[usual][0],
            "recommended_formation": SHAPES[rec][0], "formation_changed": rec != usual, "change_reason": reason,
            "team_ovr_full_squad": round(float(full.ovr.mean()), 2) if full is not None else np.nan,
            "team_ovr_usual_now": ovr.get(usual, np.nan), "team_ovr_recommended": ovr[rec],
            "absent": "; ".join(f"{r.name} ({r.availability})" for r in squad[squad.unavailable].itertuples()),
            "replaced": "; ".join(outs), "replacements": "; ".join(ins),
            "recommended_xi": ", ".join(f"{r.name} ({r.position} {r.ovr:.0f})" for r in xi.itertuples()),
            "ovr_by_formation": ", ".join(f"{SHAPES[s][0]} {v:.1f}" for s, v in sorted(ovr.items(), key=lambda kv: -kv[1])),
            "explanation": " | ".join(why)}


# ---------------------------------------------------------------- train / predict
def train(data, gate, cfg) -> ModuleResult:
    pm = data.players
    if "bps" not in pm:
        raise SystemExit("player_matches.csv chưa có cột bps (schema v3): TV2 chạy lại run_prepare.py")
    d = player_form(pm)
    seasons = sorted(d.ss.unique())
    ref_seasons = [s for s in seasons if s < gate.splits["test_from"]]
    model = OVR().fit(d, ref_seasons)
    d["ovr"] = model.score(d)
    v = validate_ovr(d, data.features, ref_seasons[-1], gate.splits["test_from"])
    table, policy, tm = stance_analysis(data.matches, data.features)
    ref_seasons = [int(x) for x in ref_seasons]
    print(f"  [4c] chiến thuật: OVR tham chiếu {ref_seasons}; R² hiệu số bàn {v['r2_gd_elo_only']:.3f} -> "
          f"{v['r2_gd_elo_plus_ovr']:.3f} khi thêm OVR; {len(tm)} lượt đội-trận có sơ đồ")
    for cls, p in policy.items():
        print(f"       đối thủ {cls:9s}: {p['stance']:9s} ({p['basis']})")
    metrics = metric_rows(NAME, "OVR đội hình xuất phát (hiệu số bàn ~ Elo + OVR)", {
        k: v[k] for k in ["r2_gd_elo_only", "r2_gd_elo_plus_ovr", "partial_corr_ovr_gd_given_elo", "goals_per_10_ovr"]},
        v["n"], f"hồi quy học trên {ref_seasons[-1]}, test từ {gate.splits['test_from']}")
    for r in table.itertuples():
        metrics += metric_rows(NAME, f"đối thủ {r.opp_class} · đá {r.stance}", {
            "points_per_match": r.points, "expected_by_elo": r.expected, "above_expected": r.above_expected,
            "ci_low": r.ci_low, "ci_high": r.ci_high}, r.n, "Transfermarkt 2013/14–2025/26")
    w = pd.DataFrame([{"module": NAME, "model": "OVR prior (25th percentile per 90)", "target": c, "feature": p,
                       "coef_standardized": np.nan, "coef_raw_unit": float(v_), "feature_mean": np.nan,
                       "feature_scale": np.nan} for c, pr in model.prior.items() for p, v_ in pr.items()])
    keep = ["season", "date", "match_id", "club_id", "element", "name", "position", "minutes", "starts",
            "total_points", "bps", "ovr"]
    return ModuleResult(NAME, {"ovr": model, "policy": policy}, {"ovr_inputs": ["total_points per 90", "bps per 90"],
                        "formations": {SHAPES[s][0]: SHAPES[s][1] for s in SHAPES}},
                        {"prior_matches": PRIOR_MATCHES, "prev_season_weight": PREV_SEASON_WEIGHT, "elo_gap": ELO_GAP,
                         "change_margin": CHANGE_MARGIN, "policy": policy},
                        metrics, w, d[keep], v["frame"], extra={"stance_table": table})


def predict(model: dict, data, lineup: pd.DataFrame | None = None) -> pd.DataFrame:
    """lineup = 4b output (availability of the next match); squad = players of the club's latest match."""
    pm, m, f = data.players, data.matches, data.features
    cur = pm[pm.season.eq(data.current_season)]
    d = player_form(pd.concat([pm, cur.sort_values("date").groupby(["element"]).tail(1)
                               .assign(match_id="NEXT", date="2100-01-01", minutes=0, starts=np.nan,
                                       total_points=0, bps=0)], ignore_index=True))
    now = d[d.match_id.eq("NEXT")].copy()
    now["ovr"] = model["ovr"].score(now)
    up = m[m.status.eq("upcoming")].sort_values(["date", "kickoff_time"])
    nxt = pd.concat([up.assign(club_id=up.home_club_id, team=up.home_team, opp=up.away_team, home=True),
                     up.assign(club_id=up.away_club_id, team=up.away_team, opp=up.home_team, home=False)]) \
        .sort_values("date").drop_duplicates("club_id")
    elo = next_elo(f)
    lu = lineup.drop_duplicates(["club_id", "element"]) if lineup is not None and len(lineup) else None
    avail = dict(zip(zip(lu.club_id, lu.element), lu.availability)) if lu is not None else None
    p_start = dict(zip(zip(lu.club_id, lu.element), lu.p_start)) if lu is not None else None
    last_match = cur.sort_values("date").groupby("club_id").match_id.last()
    rows = []
    for r in nxt.itertuples():
        squad_ids = cur[cur.match_id.eq(last_match.get(r.club_id)) & cur.club_id.eq(r.club_id)].element
        squad = now[now.element.isin(squad_ids) & now.club_id.eq(r.club_id)].copy()
        if squad.empty:
            continue
        squad["availability"] = [avail.get((r.club_id, e), "ok") if avail is not None else "ok" for e in squad.element]
        squad["unavailable"] = squad.availability.isin(["chấn thương", "treo giò"])
        squad["p_start"] = [p_start.get((r.club_id, e), np.nan) if p_start is not None else np.nan for e in squad.element]
        gap = elo.get(r.team, np.nan) - elo.get(r.opp, np.nan) + (HOME_ADV if r.home else -HOME_ADV)
        rows.append(recommend(r.club_id, r.team, r.opp, r.home, gap, squad, cur[cur.club_id.eq(r.club_id)],
                              model["policy"]) | {"match_id": r.match_id, "date": r.date})
    return pd.DataFrame(rows)
