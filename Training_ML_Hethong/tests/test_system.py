"""Tests of the system training (gate, every module, serving).   Run from the project root:
    python -m pytest Training_ML_Hethong/tests -q
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import m1_strength  # noqa: E402
import m2_style  # noqa: E402
import m3_schedule  # noqa: E402
import m4a_match  # noqa: E402
import m4b_lineup  # noqa: E402
import m5_track  # noqa: E402
import readiness_gate as rg  # noqa: E402

HAS_DATA = (rg.READY / "readiness_report.json").exists()


def gate_with(modules: dict, registry: pd.DataFrame | None = None) -> rg.Gate:
    reg = registry if registry is not None else pd.DataFrame(
        columns=["feature", "role", "status", "target_scope", "condition", "source"])
    return rg.Gate({"modules": modules}, reg, pd.DataFrame(), {"train": [2000, 2021], "dev": [2022, 2023],
                                                                "test_from": 2024})


# ---------------------------------------------------------------- gate
def test_module_not_ready_is_reported_with_owner():
    g = gate_with({"lineup": {"name": "4b", "status": "NOT_READY", "reasons": ["thiếu dữ liệu"], "waiting_on": ["TV2"]}})
    assert not g.module_ready("lineup") and "TV2" in g.why_not_ready("lineup")
    assert not g.module_ready("không_có")


def test_ready_with_conditions_is_trainable():
    assert gate_with({"style": {"status": "READY_WITH_CONDITIONS"}}).module_ready("style")


def test_filter_keeps_only_allowed_features():
    reg = pd.DataFrame({"feature": ["elo_diff", "position_diff", "diff_ppg", "diff_xg5"],
                        "role": ["model_input"] * 4, "status": ["approved", "rejected", "conditional", "conditional"],
                        "target_scope": ["both", "none", "hda", "hda"],
                        "condition": ["", "", "CI chứa 0", "train_from>=2014/15"], "source": [""] * 4})
    ok, cond, dropped = gate_with({}, reg).filter(["elo_diff", "position_diff", "diff_ppg", "diff_xg5"], "hda")
    assert ok == ["elo_diff"] and cond == ["diff_ppg"] and set(dropped) == {"position_diff", "diff_xg5"}


@pytest.fixture
def clean_copy(tmp_path, monkeypatch):
    for name in ["features.csv", "source_freshness.json"]:
        shutil.copy2(rg.DATA_DIR / name, tmp_path / name)
    shutil.copytree(rg.READY, tmp_path / "readiness")
    monkeypatch.setattr(rg, "DATA_DIR", tmp_path)
    monkeypatch.setattr(rg, "READY", tmp_path / "readiness")
    return tmp_path


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_closes_when_features_changed(clean_copy, capsys):
    with open(clean_copy / "features.csv", "ab") as fh:
        fh.write(b"\n")
    with pytest.raises(SystemExit) as e:
        rg.load("train")
    assert e.value.code == 2 and "TV4" in capsys.readouterr().out


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_opens_on_published_data_and_knows_every_module(clean_copy):
    g = rg.load("train")
    assert all(g.module_status(m) in ("READY", "READY_WITH_CONDITIONS", "NOT_READY") for m in rg.MODULES)


# ---------------------------------------------------------------- 1. strength
def team_season(n=38, start="2015-08-01"):
    d = pd.date_range(start, periods=n, freq="7D")
    pts = np.array([3, 0] * (n // 2))
    return pd.DataFrame({"season": "2015/16", "ss": 2015, "team": "A", "date": d, "pts": pts, "gf": pts // 3 * 2,
                         "ga": 1 - pts // 3, "elo": np.arange(n, dtype=float) + 1500, "xg": 1.0, "xga": 1.0,
                         "fm_xg": np.nan, "fm_xga": np.nan, "sot": 4, "sot_a": 3, "bc": 2, "bc_a": 1})


def test_strength_target_uses_only_matches_after_the_cut():
    sf = m1_strength.build_frame(team_season(), [10], "2026/27")
    row = sf.iloc[0]
    assert row.cutoff == 10 and row.n_rest == 28 and row.elo == 1510     # Elo before match 11
    assert row.rest_ppg == pytest.approx(team_season().pts.iloc[10:].mean())


def test_serving_allows_a_few_matches_without_a_statistic():
    a = team_season(10).assign(sot=[4.0] * 9 + [np.nan])
    assert np.isnan(m1_strength._inputs(a)["sot_diff_pg"])               # training rule: every match
    assert m1_strength._inputs(a, 0.8)["sot_diff_pg"] == pytest.approx(1)  # serving rule: >= 80 %


def test_strength_verdict_thresholds():
    assert m1_strength.verdict(16, 9).startswith("Đội đang chơi tốt hơn")
    assert m1_strength.verdict(4, 12).startswith("Thành tích đang cao hơn")
    assert m1_strength.verdict(8, 7).startswith("Thứ hạng phản ánh đúng")


# ---------------------------------------------------------------- 2. style
def test_style_residual_removes_strength():
    rng = np.random.default_rng(0)
    n = 200
    elo = rng.normal(1500, 100, n)
    ts = pd.DataFrame({"season": [f"{2000 + i // 20}/0{i % 9}" for i in range(n)], "team": [f"T{i % 20}" for i in range(n)],
                       "elo": elo, "a": 0.05 * elo + rng.normal(0, 1, n), "b": rng.normal(0, 1, n),
                       "c": -0.02 * elo + rng.normal(0, 1, n)})
    model = m2_style.StyleModel(["a", "b", "c"], n_axes=2).fit(ts)
    z = model.z(ts)
    assert abs(np.corrcoef(z.a, elo)[0, 1]) < 0.05 and model.elo_r2["a"] > 0.5 and model.elo_r2["b"] < 0.05
    assert z.std().round(6).eq(1).all()


# ---------------------------------------------------------------- 3. schedule
def test_away_matches_are_harder():
    base = team_season(10).assign(opp_elo=1500.0, is_home=[True] * 5 + [False] * 5)
    w = m3_schedule.windows(base, 5, 65)
    assert len(w) == 1 and w.difficulty.iloc[0] == pytest.approx(1500 + 65)   # second window: 5 away matches


# ---------------------------------------------------------------- 4a. match
def test_score_matrix_is_a_distribution():
    M = m4a_match.score_matrix([1.4, 0.9], [1.1, 2.0], rho=-0.05)
    assert np.allclose(M.sum(axis=(1, 2)), 1)


def test_selective_threshold_meets_precision_on_dev():
    P = np.array([[0.8, 0.15, 0.05]] * 10 + [[0.45, 0.3, 0.25]] * 10)
    y = np.array(["H"] * 10 + ["A"] * 5 + ["H"] * 5)
    table = m4a_match.selective_table(P, y)
    t = m4a_match.pick_threshold(table)
    assert t > 0.45 and table.set_index("threshold").loc[t, "precision_not_lose"] == 1.0
    text, _ = m4a_match.conclusion(P[[0, -1]], ["X", "X"], ["Y", "Y"], t)
    assert text == ["X sẽ không thua", "Trận cân bằng, khó đoán"]


def test_missing_feature_switches_to_fallback():
    up = pd.DataFrame({"elo_diff": [10.0, 20.0], "diff_xg5": [0.3, np.nan], "home_window_n5": [5, 2],
                       "away_window_n5": [5, 5]})
    v, f, d = m4a_match.serving_plan(up, {"elo_diff", "diff_xg5"}, {"diff_xg5": "understat"}, set(), [])
    assert v == ["main", "fallback"] and "low_confidence" in f[1]


# ---------------------------------------------------------------- 4b. lineup
def test_lineup_features_never_use_the_match_itself():
    pm = pd.DataFrame({"season": "2024/25", "element": 7, "name": "P", "position": "MID", "club_id": "ARS",
                       "match_id": [f"m{i}" for i in range(6)], "date": pd.date_range("2024-08-10", periods=6, freq="7D"),
                       "minutes": [90, 90, 0, 90, 90, 90], "starts": [1, 1, 0, 1, 1, 1], "was_home": True})
    a = m4b_lineup.build_features(pm)
    b = m4b_lineup.build_features(pm.assign(starts=[1, 1, 0, 1, 1, 0], minutes=[90, 90, 0, 90, 90, 0]))
    cols = m4b_lineup.FEATS
    pd.testing.assert_frame_equal(a[cols], b[cols])                     # last row's own target changes nothing
    assert a.prev_start.tolist()[1:] == [1, 1, 0, 1, 1] and a.n_prev.tolist() == list(range(6))
    assert a.days_since_played.iloc[3] == 14                            # did not play the match before


def test_xi_score_counts_top_11():
    rows = []
    for i in range(14):
        rows.append({"match_id": "m", "club_id": "C", "starts": int(i < 11), "prev_start": int(i < 10 or i == 13)})
    d = pd.DataFrame(rows)
    s = m4b_lineup.xi_scores(d, np.linspace(1, 0, 14))
    assert s["xi_correct_of_11"] == 11 and s["baseline_prev_xi_correct_of_11"] == 10


# ---------------------------------------------------------------- 5. track
def test_track_does_not_publish_before_min_resolved(tmp_path, monkeypatch):
    monkeypatch.setattr(rg, "OUTPUTS", tmp_path)
    pd.DataFrame({"match_id": ["m1"], "date": ["2026-12-05"], "kickoff_time": ["15:00"],
                  "generated_at": ["2026-12-04T10:00:00+07:00"], "p_home": [0.6], "p_away": [0.2],
                  "conclusion": ["X sẽ không thua"], "pred_result": ["H"], "likeliest_score": ["1-0"]}) \
        .to_csv(tmp_path / "predictions_history.csv", index=False)
    m = pd.DataFrame({"match_id": ["m1"], "status": ["played"], "result": ["D"], "home_goals": [1], "away_goals": [1]})
    s = m5_track.summary(m, None, 30).set_index("what")
    assert not s.publish.any() and s.loc["4a: kết luận 'không thua' đúng", "value"] == 1.0


# ---------------------------------------------------------------- trained artefacts
TRAINED = (rg.MODELS / "model_features.json").exists()


@pytest.mark.skipif(not TRAINED, reason="run train.py first")
def test_every_trained_module_has_metrics_weights_and_training_data():
    mf = json.loads((rg.MODELS / "model_features.json").read_text(encoding="utf-8"))
    metrics = pd.read_csv(rg.MODELS / "test_metrics.csv")
    for k in mf["modules"]:
        assert (metrics.module == k).any(), k
        assert (rg.MODELS / "weights" / f"{k}_weights.csv").exists()
        assert any((rg.MODELS / "training_data").glob(f"{k}.csv*"))


@pytest.mark.skipif(not (TRAINED and HAS_DATA), reason="run readiness.py and train.py first")
def test_match_model_only_uses_attributes_the_gate_allows():
    mf = json.loads((rg.MODELS / "model_features.json").read_text(encoding="utf-8"))
    reg = pd.read_csv(rg.READY / "feature_registry.csv", encoding="utf-8-sig")
    allowed = set(reg[reg.status.isin(["approved", "conditional"])].feature)
    feats = mf["modules"]["match"]["features"]["main"]
    assert set(feats["hda"]) | set(feats["goals"]) <= allowed


# ---------------------------------------------------------------- 4b. injuries
def test_out_player_cannot_start_and_doubtful_is_scaled():
    rows = pd.DataFrame({"match_id": ["m", "m", "m"], "element": [1, 2, 3], "p_start": [0.9, 0.9, 0.9]})
    av = pd.DataFrame({"match_id": ["m", "m"], "element": [1, 2], "status": ["Out", "Doubtful"],
                       "reason_category": ["injury", "injury"]})
    out = m4b_lineup.apply_availability(rows, av, 0.5)
    assert out.p_start.tolist() == [0.0, 0.45, 0.9]
    assert out.availability.tolist() == ["chấn thương", "bỏ ngỏ", "ok"]


# ---------------------------------------------------------------- 4c. tactics
import m4c_tactics  # noqa: E402


def squad_frame(fwd_ovr=(85, 80, 60), mid_ovr=(84, 83, 82, 81, 80, 79), unavailable=()):
    rows = [{"element": 1, "name": "G", "position": "GK", "ovr": 80}]
    rows += [{"element": 10 + i, "name": f"D{i}", "position": "DEF", "ovr": 80 - i} for i in range(5)]
    rows += [{"element": 20 + i, "name": f"M{i}", "position": "MID", "ovr": o} for i, o in enumerate(mid_ovr)]
    rows += [{"element": 30 + i, "name": f"F{i}", "position": "FWD", "ovr": o} for i, o in enumerate(fwd_ovr)]
    s = pd.DataFrame(rows)
    s["unavailable"] = s.element.isin(unavailable)
    s["availability"] = np.where(s.unavailable, "chấn thương", "ok")
    return s


def history_433():
    rows = []
    for k in range(5):
        for e, pos in [(1, "GK")] + [(10 + i, "DEF") for i in range(4)] + [(20 + i, "MID") for i in range(3)] + \
                [(30 + i, "FWD") for i in range(3)]:
            rows.append({"match_id": f"h{k}", "date": f"2026-0{k + 1}-01", "element": e, "position": pos, "starts": 1})
    return pd.DataFrame(rows)


POLICY = {"mạnh hơn": {"prefer": ["phòng ngự", "cân bằng"], "stance": "nên đá phòng ngự / cân bằng", "basis": ""},
          "ngang tầm": {"prefer": ["cân bằng", "tấn công"], "stance": "nên đá cân bằng / tấn công", "basis": ""},
          "yếu hơn": {"prefer": ["tấn công"], "stance": "nên đá tấn công", "basis": ""}}


def test_forward_out_without_good_replacement_switches_to_more_midfielders():
    s = squad_frame(fwd_ovr=(90, 85, 84, 50), unavailable=(30,))   # best striker out, the 4th one only OVR 50
    r = m4c_tactics.recommend("C", "Team", "Opp", True, 0, s, history_433(), POLICY)
    assert r["usual_formation"] == "4-3-3" and r["formation_changed"] and r["change_reason"] == "absences"
    assert r["recommended_formation"] in ("4-2-3-1", "3-5-2", "4-4-2")
    assert r["team_ovr_recommended"] >= r["team_ovr_usual_now"] + m4c_tactics.CHANGE_MARGIN
    assert "F0" in r["replaced"] and "F3" in r["replacements"]


def test_not_enough_forwards_for_the_usual_shape():
    r = m4c_tactics.recommend("C", "Team", "Opp", True, 0, squad_frame(unavailable=(30,)), history_433(), POLICY)
    assert r["formation_changed"] and np.isnan(r["team_ovr_usual_now"]) and "không đủ cầu thủ" in r["explanation"]


def test_stronger_opponent_moves_away_from_attacking_when_it_costs_little():
    r = m4c_tactics.recommend("C", "Team", "Opp", False, -200, squad_frame(), history_433(), POLICY)
    assert r["opponent_class"] == "mạnh hơn" and r["recommended_formation"] not in ("4-3-3", "3-4-3")
    assert r["change_reason"] == "stance" and r["team_ovr_recommended"] >= r["team_ovr_usual_now"] - m4c_tactics.CHANGE_MARGIN


def test_stance_is_only_advice_when_the_squad_is_built_to_attack():
    # strong forwards, weak midfield: any non-attacking shape loses > CHANGE_MARGIN -> keep 4-3-3 with a note
    s = squad_frame(fwd_ovr=(95, 94, 93), mid_ovr=(60, 59, 58, 57, 56, 55))
    r = m4c_tactics.recommend("C", "Team", "Opp", False, -200, s, history_433(), POLICY)
    assert r["recommended_formation"] == "4-3-3" and not r["formation_changed"]
    assert "nên đá phòng ngự / cân bằng thay vì tấn công" in r["explanation"]


def test_full_squad_keeps_usual_shape():
    r = m4c_tactics.recommend("C", "Team", "Opp", True, 0, squad_frame(), history_433(), POLICY)
    assert not r["formation_changed"] and r["change_reason"] == "keep"


def test_stance_of_formation_labels():
    assert m4c_tactics.stance_of("4-3-3 Attacking") == "tấn công"
    assert m4c_tactics.stance_of("5-4-1") == "phòng ngự"
    assert m4c_tactics.stance_of("4-2-3-1") == "cân bằng"
    assert m4c_tactics.stance_of(None) is None


@pytest.mark.skipif(not (rg.OUTPUTS / "lineup_predictions.csv").exists(), reason="run predict.py first")
def test_lineup_prediction_has_one_row_per_player():
    lu = pd.read_csv(rg.OUTPUTS / "lineup_predictions.csv")
    assert not lu.duplicated(["club_id", "element"]).any()


# ---------------------------------------------------------------- 4a for any two clubs (pairs.py) + output contract
import output_schema  # noqa: E402
import pairs  # noqa: E402


def toy_matches():
    """Two clubs per season, 2 played matches in 2025/26, 2026/27 has one played match and one upcoming fixture."""
    rows = [("EPL_2025_2026_AAA_BBB", "2025/26", "2025-08-16", "AAA", "A", "BBB", "B", "played", 2, 0),
            ("EPL_2025_2026_BBB_AAA", "2025/26", "2025-12-20", "BBB", "B", "AAA", "A", "played", 1, 1),
            ("EPL_2026_2027_CCC_AAA", "2026/27", "2026-08-15", "CCC", "C", "AAA", "A", "played", 0, 3),
            ("EPL_2026_2027_BBB_CCC", "2026/27", "2026-08-22", "BBB", "B", "CCC", "C", "upcoming", None, None)]
    m = pd.DataFrame(rows, columns=["match_id", "season", "date", "home_club_id", "home_team", "away_club_id",
                                    "away_team", "status", "home_goals", "away_goals"])
    m["result"] = np.select([m.home_goals > m.away_goals, m.home_goals == m.away_goals], ["H", "D"], "A")
    m.loc[m.status.ne("played"), "result"] = None
    for c in ["kickoff_time", "gameweek", "provisional"]:
        m[c] = None
    m["postponed"] = False
    for side in ("home", "away"):
        for c in ["shots_on_target", "xg", "possession", "pass_accuracy", "big_chances", "shots_inside_box",
                  "touches_opp_box", "fm_xgot"]:
            m[f"{side}_{c}"] = np.nan
    for b in ["avg", "b365"]:
        for s in ["home", "draw", "away"]:
            m[f"{b}_{s}_odds"] = np.nan
    return m


def test_pair_rows_equal_the_scheduled_fixture_on_toy_data():
    m = toy_matches()
    F = pairs.features_module()
    real = F.build_features(m).set_index("match_id").loc["EPL_2026_2027_BBB_CCC"]
    p = pairs.pair_features(m, [("BBB", "CCC")], "2026/27", pd.Timestamp("2026-08-22")).iloc[0]
    cols = [c for c in F.feature_columns(F.build_features(m)) if c != "home_form" and c != "away_form"]
    assert np.allclose(pd.to_numeric(p[cols], errors="coerce").astype(float),
                       pd.to_numeric(real[cols], errors="coerce").astype(float), equal_nan=True)
    assert p.home_form == real.home_form and p.match_id.startswith("PAIR_")


def test_pairs_cover_every_ordered_pair_and_reject_bad_requests():
    m = toy_matches()
    allp = pairs.pair_features(m, season="2026/27")
    assert len(allp) == 3 * 2 and not (allp.home_club_id == allp.away_club_id).any()
    with pytest.raises(ValueError):
        pairs.synthetic_fixtures(m, [("AAA", "AAA")], "2026/27", pd.Timestamp("2026-09-01"))
    with pytest.raises(ValueError):
        pairs.synthetic_fixtures(m, [("AAA", "ZZZ")], "2026/27", pd.Timestamp("2026-09-01"))


def test_pairs_do_not_change_each_other_or_the_real_fixtures():
    m = toy_matches()
    F = pairs.features_module()
    alone = F.build_features(m).set_index("match_id").loc["EPL_2026_2027_BBB_CCC", "elo_diff"]
    with_pairs = pairs.pair_features(m, season="2026/27")
    again = F.build_features(pd.concat([m, pairs.synthetic_fixtures(m, [("AAA", "BBB")], "2026/27",
                                                                     pd.Timestamp("2026-08-20"))]))
    assert again.set_index("match_id").loc["EPL_2026_2027_BBB_CCC", "elo_diff"] == alone
    assert with_pairs.set_index(["home_club_id", "away_club_id"]).loc[("BBB", "CCC"), "elo_diff"] == alone


def test_top_scores_lists_the_three_most_likely_scores():
    M = m4a_match.score_matrix([1.6], [0.9], -0.05)
    s = pairs.top_scores(M)[0].split("; ")
    assert len(s) == 3 and s[0].split(" ")[0] in ("1-0", "1-1", "2-0", "2-1")
    probs = [float(x.split("(")[1].rstrip("%)")) for x in s]
    assert probs == sorted(probs, reverse=True)


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_pair_features_equal_scheduled_fixtures_on_real_data():
    import common
    data = common.load_data()
    up = data.features[data.features.status.eq("upcoming")]
    if up.empty:
        pytest.skip("no upcoming fixture")
    up = up[up.date.eq(up.date.min())]
    p = pairs.pair_features(data.matches, list(zip(up.home_club_id, up.away_club_id)), data.current_season,
                            pd.Timestamp(up.date.iloc[0]))
    p = p.set_index(["home_club_id", "away_club_id"])
    u = up.set_index(["home_club_id", "away_club_id"])
    num = [c for c in u.columns if c in p.columns and pd.api.types.is_numeric_dtype(u[c]) and
           not c.startswith(("odds_", "home_goals", "away_goals", "gameweek", "ss"))]
    a = p.loc[u.index, num].apply(pd.to_numeric, errors="coerce").to_numpy(float)
    b = u[num].apply(pd.to_numeric, errors="coerce").to_numpy(float)
    assert np.allclose(a, b, equal_nan=True)


def test_output_schema_matches_files():
    problems = output_schema.check(rg.OUTPUTS)
    assert not problems, problems


def test_output_schema_documents_every_file_with_key_and_screen():
    for name, spec in output_schema.FILES.items():
        assert spec["grain"] and spec["key"] and spec["screen"], name
        assert all(k in output_schema.columns_of(name) for k in spec["key"]), name


def test_track_record_ignores_predictions_made_after_kickoff():
    h = pd.DataFrame({"match_id": ["M1", "M1", "M2"], "date": ["2026-12-03", "2026-12-03", "2026-12-06"],
                      "kickoff_time": ["20:00", "20:00", "15:00"], "p_home": [0.4, 0.9, 0.5],
                      "generated_at": ["2026-12-03T10:00:00+07:00",     # 03:00 UTC, before 20:00 London: kept
                                       "2026-12-04T10:00:00+07:00",     # after the match: never scored
                                       "2026-12-04T10:00:00+07:00"]})
    kept = m5_track.before_kickoff(h, ["match_id"]).set_index("match_id")
    assert kept.loc["M1", "p_home"] == 0.4 and "M2" in kept.index and len(kept) == 2


def test_kickoff_is_converted_from_london_time():
    ko = m5_track.kickoff_utc(pd.Series(["2026-07-01", "2026-12-01"]), pd.Series(["15:00", "15:00"]))
    assert ko.dt.hour.tolist() == [14, 15]                                 # BST in summer, GMT in winter


# ---------------------------------------------------------------- 4a probability source, reliability; 6. season
import m6_season  # noqa: E402


def test_matrix_probabilities_sum_to_one_and_follow_the_goals():
    M = m4a_match.score_matrix([2.2, 0.8], [0.7, 2.0], -0.04)
    P = m4a_match.matrix_hda(M)
    assert np.allclose(P.sum(1), 1) and P[0, 0] > P[0, 2] and P[1, 2] > P[1, 0]


def test_reliability_lookup_uses_the_confidence_bin():
    y = np.array(["H"] * 6 + ["A"] * 4)
    P = np.array([[0.7, 0.2, 0.1]] * 10)
    t = m4a_match.reliability_table(P, y)
    r = m4a_match.reliability_of(np.array([0.72, 0.30]), t)
    assert r.hist_fav_win_rate.iloc[0] == pytest.approx(0.6) and r.hist_n.iloc[0] == 10 and r.hist_n.iloc[1] == 0


def test_simulation_keeps_points_already_won_and_ranks_by_points():
    base = pd.DataFrame({"played": [37, 37, 37], "pts": [90, 60, 30], "gf": [80, 50, 30], "ga": [20, 40, 70]},
                        index=["A", "B", "C"])
    # one fixture left between B and C; A is champion whatever happens
    pos, pts = m6_season.simulate(base, np.array([1]), np.array([2]), np.array([1.5]), np.array([1.0]), 0.1, 2000)
    assert (pos[:, 0] == 1).all() and (pts[:, 0] == 90).all()
    assert set(np.unique(pts[:, 1])) <= {60, 61, 63} and (pos[:, 2] == 3).all()


def test_rps_is_zero_for_a_perfect_forecast():
    probs = np.eye(3)
    assert m6_season.rps(probs, np.array([1, 2, 3])) == 0
    assert m6_season.rps(probs[::-1], np.array([1, 2, 3])) > 0


def test_remaining_fixtures_complete_the_double_round_robin():
    m = toy_matches()
    left = m6_season.remaining_pairs(m, "2026/27")
    played = {("CCC", "AAA")}
    assert len(left) == 3 * 2 - len(played) and not (set(left) & played)


def test_explanation_groups_inputs_and_names_the_favoured_team():
    assert m4a_match.factor_group("home_home_goals_against5") == "phong độ 5 trận gần nhất"
    assert m4a_match.factor_group("elo_diff") == m4a_match.factor_group("home_elo") == "sức mạnh Elo"
    assert m4a_match.factor_group("h2h_home_points") == "thành tích đối đầu"
    rng = np.random.default_rng(0)
    n = 600
    d = pd.DataFrame({"elo_diff": rng.normal(0, 100, n), "home_goals_for5": rng.normal(1.4, 0.5, n), "ss": 2000})
    d["home_goals"] = rng.poisson(np.exp(0.3 + 0.004 * d.elo_diff))
    d["away_goals"] = rng.poisson(np.exp(0.1 - 0.004 * d.elo_diff))
    d["result"] = np.select([d.home_goals > d.away_goals, d.home_goals == d.away_goals], ["H", "D"], "A")
    v = m4a_match.Variant(["elo_diff"], ["elo_diff", "home_goals_for5"], 1.0, 0.01, "poisson")
    v.poisson = m4a_match.fit_poisson(d, v.poi_feats, 0.01)
    x = pd.DataFrame({"elo_diff": [250.0], "home_goals_for5": [1.4]})
    txt = m4a_match.explain(v, x, ["Home"], ["Away"])[0]
    assert txt.startswith("sức mạnh Elo (chênh Elo +250)") and "cho Home" in txt


def test_draw_label_only_for_tight_matches_and_never_changes_probabilities():
    P = np.array([[0.30, 0.28, 0.42], [0.60, 0.25, 0.15], [0.34, 0.29, 0.37]])
    before = P.copy()
    lab = m4a_match.result_label(P, 0.10)
    assert list(lab) == ["A", "H", "D"] and (P == before).all()
    assert list(m4a_match.result_label(P, 0.0)) == ["A", "H", "A"]


def test_draw_margin_respects_the_accuracy_tolerance():
    rng = np.random.default_rng(1)
    P = rng.dirichlet([3, 2, 2.5], 3000)
    y = np.array(["H", "D", "A"])[[rng.choice(3, p=p) for p in P]]
    m, t = m4a_match.pick_draw_margin(P, y)
    assert t.set_index("draw_margin").accuracy[m] >= t.accuracy.iloc[0] - m4a_match.DRAW_ACC_TOLERANCE


def test_gate_lists_own_model_inputs_with_their_first_season():
    reg = pd.DataFrame({"feature": ["home_shots_on_target5", "elo_diff", "x_fresh"], "role": ["model_input"] * 3,
                        "status": ["conditional", "approved", "conditional"], "target_scope": ["goals", "both", "goals"],
                        "condition": ["chỉ dùng nếu cải thiện trên dev; train_from>=2013/14", "",
                                      "train_from>=2016/17; source_fresh"], "source": [""] * 3})
    g = gate_with({}, reg)
    assert g.own_model(reg.feature.tolist(), "goals") == {"home_shots_on_target5": 2013}
