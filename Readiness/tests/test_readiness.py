"""Contract tests for the readiness gate.   Run from the project root:  python -m pytest Readiness/tests -q"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import readiness as rd  # noqa: E402

CFG = rd.load_json(rd.READINESS_CONFIG)
HAS_DATA = (rd.DATA_DIR / "features.csv").exists() and (rd.DATA_DIR / "feature_spec.csv").exists()
needs_data = pytest.mark.skipif(not HAS_DATA, reason="data/clean v3 contract (feature_spec.csv) not found")


def feature(**kw):
    """A clean, numeric, pre-match model input; override fields per test."""
    base = dict(availability="pre_match", role="model_input", numeric=True, n_valid_trdev=7000, missing_train=0.0,
                first_valid_season="2000/01", first_dense_season="2000/01", psi_train_dev=0.01,
                psi_train_current=0.02, source="football_data", source_stale=False)
    base.update(kw)
    return base


USEFUL = {"test_id": "I1", "filter": "", "outcome_hda": "useful", "outcome_goals": "no_gain"}


# ---------------------------------------------------------------- feature decisions (pure function)
def test_useful_clean_feature_is_approved():
    status, cond, reasons, scope = rd.decide_status(feature(), USEFUL, CFG)
    assert (status, scope) == ("approved", "hda") and reasons == ["I1"]


def test_post_match_column_is_rejected_T1_even_if_useful():   # e.g. home_goals copied into home_cheat
    status, _, reasons, _ = rd.decide_status(feature(availability="post_match"), USEFUL, CFG)
    assert status == "rejected" and reasons == ["T1"]


def test_60pct_missing_becomes_conditional_with_train_window():
    status, cond, reasons, _ = rd.decide_status(feature(missing_train=0.6, first_dense_season="2015/16"), USEFUL, CFG)
    assert status == "conditional" and "Q1" in reasons and "train_from>=2015/16" in cond


def test_stale_source_becomes_conditional_Q6():
    status, cond, reasons, _ = rd.decide_status(feature(source="understat", source_stale=True), USEFUL, CFG)
    assert status == "conditional" and "Q6" in reasons and "source_fresh(understat)" in cond


def test_measurement_break_becomes_conditional_S3():
    status, cond, reasons, _ = rd.decide_status(feature(break_season="2013/14"), USEFUL, CFG)
    assert status == "conditional" and "S3" in reasons and "train_from>=2013/14" in cond


@needs_data
def test_shots_on_target_definition_change_is_detected_and_resolved(data):
    """football-data changed its shots-on-target definition in 2013/14 (DR-008). The detector must still see the
    jump when the old values are put back, and the published column (rule R13) must no longer have it."""
    m, _, spec, _ = data
    sides = ["home_shots_on_target", "away_shots_on_target"]
    published = {b["column"]: b["season"] for b in rd.measurement_breaks(m, spec, CFG)}
    assert not any(c in published for c in sides)
    if "home_shots_on_target_legacy" in m:
        mixed = m.assign(**{c: m[c].fillna(m[f"{c}_legacy"]) for c in sides})
        breaks = {b["column"]: b["season"] for b in rd.measurement_breaks(mixed, spec, CFG)}
        assert breaks.get("home_shots_on_target") == "2013/14" and breaks.get("away_shots_on_target") == "2013/14"


def test_external_reference_is_comparison_only_T3():
    status, cond, reasons, _ = rd.decide_status(feature(role="reference"), USEFUL, CFG)
    assert status == "rejected" and reasons == ["T3"] and "mốc tham chiếu bên ngoài" in cond


def test_untested_feature_is_not_approved():
    assert rd.decide_status(feature(), None, CFG)[0] == "rejected"


def test_no_gain_is_rejected():
    test = {**USEFUL, "outcome_hda": "no_gain"}
    assert rd.decide_status(feature(), test, CFG)[0] == "rejected"


# ---------------------------------------------------------------- automatic screening (IA) and column catalogue
SCREEN = {"test_id": "IA3", "kind": "screen", "filter": "", "outcome_hda": "useful", "outcome_goals": "no_gain"}


def test_screened_useful_feature_is_at_most_conditional():
    status, cond, reasons, scope = rd.decide_status(feature(), SCREEN, CFG)
    assert status == "conditional" and scope == "hda" and reasons[:2] == ["IA", "IA3"] and "dev" in cond


def test_screened_weak_feature_is_rejected_not_tried_on_dev():
    weak = {**SCREEN, "outcome_hda": "weak", "outcome_goals": "weak"}
    status, _, reasons, _ = rd.decide_status(feature(), weak, CFG)
    assert status == "rejected" and reasons[0] == "IA"


def test_screened_feature_still_gets_post_match_and_missing_rules():
    assert rd.decide_status(feature(availability="post_match"), SCREEN, CFG)[0] == "rejected"
    status, cond, _, _ = rd.decide_status(feature(missing_train=0.6, first_dense_season="2016/17"),
                                         {**SCREEN, "filter": "fm"}, CFG)
    assert status == "conditional" and "train_from>=2016/17" in cond and "fm_n5>=3" in cond


def test_screening_groups_cover_every_untested_pre_match_input_once():
    metrics = pd.DataFrame([
        dict(feature="home_ppg", role="model_input", numeric=True, availability="pre_match", n_valid_trdev=9000,
             source="football_data"),
        dict(feature="away_ppg", role="model_input", numeric=True, availability="pre_match", n_valid_trdev=9000,
             source="football_data"),
        dict(feature="home_possession5", role="model_input", numeric=True, availability="pre_match",
             n_valid_trdev=5000, source="fotmob"),
        dict(feature="elo_diff", role="model_input", numeric=True, availability="pre_match", n_valid_trdev=9000,
             source="football_data"),                                       # already in I1 -> not screened
        dict(feature="home_xgot5", role="model_input", numeric=True, availability="pre_match", n_valid_trdev=500,
             source="fotmob"),                                              # too little data -> left to Q5
        dict(feature="home_window_n5", role="filter", numeric=True, availability="pre_match", n_valid_trdev=9000,
             source="football_data")])
    groups = {g["stem"]: g for g in rd.screening_groups(metrics, CFG)}
    assert set(groups) == {"ppg", "possession5"}
    assert groups["ppg"]["add"] == ["home_ppg", "away_ppg"] and groups["ppg"]["filter"] == ""
    assert groups["possession5"]["filter"] == "fm"


def test_feature_stem_maps_pre_match_features_to_their_raw_statistic():
    import column_catalog as cc
    assert cc.feature_stem("diff_shots_on_target5") == "shots_on_target"
    assert cc.feature_stem("home_xga5") == "xg"
    assert cc.feature_stem("away_box_shots_against5") == "shots_inside_box"
    assert cc.raw_stem("home_shots_on_target_legacy") == "shots_on_target"


@needs_data
def test_column_catalog_gives_every_clean_column_one_use():
    import column_catalog as cc
    out = rd.OUT
    if not (out / "column_catalog.csv").exists():
        pytest.skip("readiness.py has not been run yet")
    cat = pd.read_csv(out / "column_catalog.csv")
    spec = pd.read_csv(rd.DATA_DIR / "feature_spec.csv")
    assert len(cat) == len(spec) and not cat.duplicated(["file", "column"]).any()
    assert cat.use.isin(cc.USE_ORDER).all()
    post = cat[cat.file.eq("matches.csv") & cat.timing.eq("post_match")]
    assert not post.use.isin(["dùng ngay", "thử trên dev", "mô hình riêng"]).any()   # never a direct input


def test_bootstrap_sees_a_real_improvement_and_no_effect():
    rng = np.random.default_rng(0)
    clusters = np.repeat(np.arange(300), 10)
    d, lo, hi, p = rd.cluster_bootstrap(rng.normal(-0.01, 0.05, 3000), clusters, 1000, 0)
    assert hi < 0 and p < 0.05
    d, lo, hi, p = rd.cluster_bootstrap(rng.normal(0, 0.05, 3000), clusters, 1000, 0)
    assert lo < 0 < hi


# ---------------------------------------------------------------- layer 1 on real data (copied to a temp folder)
@pytest.fixture(scope="module")
def data():
    m = pd.read_csv(rd.DATA_DIR / "matches.csv", low_memory=False)
    f = pd.read_csv(rd.DATA_DIR / "features.csv", low_memory=False)
    spec = pd.read_csv(rd.DATA_DIR / "feature_spec.csv")
    contract = rd.load_json(rd.CONFIG / "data_contract.json")
    return m, f, spec, contract


@needs_data
def test_published_data_passes_layer1(data):
    m, f, spec, contract = data
    assert rd.check_manifest(rd.DATA_DIR, m, f) == []
    assert rd.check_qa(rd.DATA_DIR) == []
    assert rd.check_schema(f, spec, contract) == []
    assert rd.check_seasons(m, contract)[0] == []


@needs_data
def test_edited_features_csv_fails_D1(data, tmp_path):
    m, f, _, _ = data
    for name in ["features.csv", "matches.csv", "feature_spec.csv", "source_manifest.json"]:
        shutil.copy2(rd.DATA_DIR / name, tmp_path / name)
    with open(tmp_path / "features.csv", "ab") as fh:     # one extra byte after TV2 published the file
        fh.write(b"\n")
    out = rd.check_manifest(tmp_path, m, f)
    assert [o["code"] for o in out] == ["D1"] and "features.csv" in out[0]["detail"]


@needs_data
def test_unknown_column_fails_D6_with_its_name(data):
    m, f, spec, contract = data
    out = rd.check_schema(f.assign(cot_thu=1), spec, contract)
    assert out[0]["code"] == "D6" and "cot_thu" in out[0]["detail"]


@needs_data
def test_schema_version_mismatch_fails_D6(data):
    m, f, spec, contract = data
    assert rd.check_schema(f, spec, {**contract, "schema_version": contract["schema_version"] + 1})[0]["code"] == "D6"


def test_failed_qa_fails_D2(tmp_path):
    (tmp_path / "qa_report.json").write_text(json.dumps({"failed": ["result matches score"]}), encoding="utf-8")
    assert rd.check_qa(tmp_path)[0]["code"] == "D2"


@needs_data
def test_undeclared_short_season_fails_D5(data):
    m, _, _, contract = data
    short = m.drop(m.index[m.season.eq("2010/11")][:5])
    block, _ = rd.check_seasons(short, contract)
    assert block and "2010/11" in block[0]["detail"]


# ---------------------------------------------------------------- routing: who has to fix what
ALL_CODES = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "DR", "Q6", "Q7", "S1", "S2", "S3", "R2", "Y7", "U1",
             "M0", "M1", "M2", "CH", "E1", "Q8", "SC1", "P1", "ST1", "L1", "L2", "K1", "W1", "W2"]


def test_every_check_code_has_an_owner_and_an_action():
    owners = CFG["issue_owners"]
    assert set(ALL_CODES) <= set(owners)
    assert all(o["owner"] in rd.PEOPLE and o["action"] and o["title"] and o["done_when"] for o in owners.values())
    modules = set(CFG["modules"]) | {"all"}
    assert all(set(o.get("modules", [])) <= modules for o in owners.values())


def test_data_problem_goes_to_TV2_and_TV7_is_told():
    r = rd.route([{"code": "D6", "detail": "cột lạ"}], "BLOCK", CFG)[0]
    assert r["owner"] == "TV2" and "TV7" in r["notify"].split(",") and r["severity"] == "BLOCK"


def test_issue_files_split_by_person():
    issues = pd.DataFrame(rd.route([{"code": "D6", "detail": "cột lạ"}, {"code": "M1", "detail": "position_diff"}],
                                   "WARN", CFG))
    rep = {"verdict": "FAIL", "created_at": "t", "inputs": {"features_sha256": "a" * 64, "n_matches": 1}}
    tv2, tv7 = rd.issues_md("TV2", rep, issues), rd.issues_md("TV7", rep, issues)
    assert "cột lạ" in tv2.split("## Để biết")[0] and "position_diff" not in tv2
    assert "position_diff" in tv7.split("## Để biết")[0] and "cột lạ" in tv7.split("## Để biết")[1]


def test_model_using_rejected_feature_is_reported_to_TV7(tmp_path, monkeypatch):
    reg = pd.DataFrame({"feature": ["elo_diff", "position_diff"], "role": ["model_input"] * 2,
                        "status": ["approved", "rejected"], "target_scope": ["both", "none"]})
    mf = tmp_path / "model_features.json"
    mf.write_text(json.dumps({"features_sha256": "x", "models": {"main": {"hda": ["elo_diff", "position_diff", "lam_diff"]}}}),
                  encoding="utf-8")
    monkeypatch.setattr(rd, "MODEL_FEATURES", mf)
    codes = {o["code"]: o["detail"] for o in rd.check_model(reg, "y", None)}
    assert "position_diff" in codes["M1"] and "lam_diff" not in codes["M1"] and "M2" in codes
    monkeypatch.setattr(rd, "MODEL_FEATURES", tmp_path / "missing.json")
    assert rd.check_model(reg, "y", None)[0]["code"] == "M0"


def test_fixed_request_is_reopened_when_check_still_fails(tmp_path, monkeypatch):
    p = tmp_path / "data_requests.csv"
    pd.DataFrame([{"request_id": "DR-001", "check_code": "D6", "status": "fixed"}]).to_csv(p, index=False)
    monkeypatch.setattr(rd, "REQUESTS", p)
    assert rd.recheck_requests([{"code": "D6", "detail": "x"}])[0]["code"] == "DR"
    assert rd.recheck_requests([]) == []


# ---------------------------------------------------------------- system modules
import readiness_modules as rm  # noqa: E402


def test_repeated_findings_are_merged_into_one_item():
    issues = pd.DataFrame(rd.route([{"code": "S1", "detail": "a: psi = 0.2"}, {"code": "S1", "detail": "b: psi = 0.15"},
                                    {"code": "Q6", "detail": "understat cũ"}], "WARN", CFG), columns=rd.ISSUE_COLUMNS)
    out = rd.consolidate(issues)
    assert len(out) == 2 and out.loc[out.code.eq("S1"), "detail"].iloc[0].startswith("2 mục")


def test_issue_item_says_module_evidence_action_and_done_when():
    issues = pd.DataFrame(rd.route([{"code": "SC1", "detail": "6 trận sắp đá", "evidence": "tương quan -0.24"}], "WARN", CFG),
                          columns=rd.ISSUE_COLUMNS)
    rep = {"verdict": "PASS_WITH_WARNINGS", "created_at": "t", "inputs": {"features_sha256": "a" * 64, "n_matches": 1},
           "modules": {"schedule": {"name": "3. Độ khó lịch thi đấu", "status": "READY_WITH_CONDITIONS",
                                    "reasons": ["thiếu lịch"], "waiting_on": ["TV2"]}}}
    md = rd.issues_md("TV2", rep, issues)
    for text in ["3. Độ khó lịch thi đấu", "tương quan -0.24", "Việc cần làm", "Xong khi", "Mô-đun đang chờ bạn"]:
        assert text in md


def _strength_tests(outcome, d=-0.02):
    return pd.DataFrame([{"test_id": "P3", "features": "xgd_pg", "delta_mse": d, "ci_low": d - 0.01, "ci_high": d + 0.005
                          if outcome == "weak" else d / 2, "outcome": outcome, "r2_base": 0.5, "r2_new": 0.55, "note": ""}])


def test_strength_input_from_stale_source_is_conditional_Q6():
    reg = rm.strength_registry(_strength_tests("useful"), CFG, {"sources": {"understat": {"stale": True}}}, {})
    r = reg.set_index("feature").loc["xgd_pg"]
    assert r.status == "conditional" and "Q6" in r.reason_codes and "source_fresh(understat)" in r.condition


def test_strength_input_without_gain_is_rejected():
    reg = rm.strength_registry(_strength_tests("no_gain", d=0.01), CFG, {}, {})
    assert reg.set_index("feature").loc["xgd_pg", "status"] == "rejected"
    assert reg.set_index("feature").loc["elo", "reason_codes"] == "I0"        # no test given -> not used


def test_style_rejects_unstable_statistic_and_keeps_stable_one():
    rng = np.random.default_rng(0)
    rows = []
    for t in range(20):
        style = rng.normal()                       # a team trait that persists across seasons
        for y in range(2016, 2024):
            for _ in range(10):
                rows.append({"season": f"{y}/{str(y + 1)[-2:]}", "ss": y, "team": f"T{t}", "elo": 1500 + 10 * t,
                             "st_tackles": 20 + 3 * style + rng.normal(0, 1), "st_corners": 5 + rng.normal(0, 3)})
    tm = pd.DataFrame(rows)
    cfg = {**CFG, "style": {**CFG["style"], "candidates": ["tackles", "corners"]}}
    reg, axes = rm.style_checks(tm, cfg, "2099/00", {})
    st = reg.set_index("feature").status
    assert st["tackles"] == "approved" and st["corners"] == "rejected"


def test_lineup_is_not_ready_without_player_file(tmp_path):
    mod, issues = rm.lineup_checks(tmp_path, tmp_path, CFG)
    assert mod["status"] == "NOT_READY" and "L1" in [i["code"] for i in issues]


@needs_data
def test_schedule_difficulty_explains_points_on_real_data(data):
    m, f, _, _ = data
    tm = rm.team_matches(m, f, [])
    splits = rd.load_json(rd.CONFIG / "splits.json")
    mod, _ = rm.schedule_checks(tm, m, f, splits, CFG)
    ev = mod["evidence"]
    assert ev["ci_high"] < 0 and ev["points_easiest20"] > ev["points_hardest20"]


def _style_reg(n=6):
    return pd.DataFrame({"feature": [f"s{i}" for i in range(n)], "status": ["approved"] * n})


def test_style_axes_are_judged_axis_by_axis():
    sc = CFG["style"]
    one_stable = rm.style_module(_style_reg(), {"stability": 0.695, "stability_by_axis": [0.886, 0.505]}, sc)
    assert one_stable["status"] == "READY_WITH_CONDITIONS"
    assert "chỉ trục 1 ổn định" in one_stable["reasons"][0] and "chưa hiển thị trục" not in one_stable["reasons"][0]
    none_stable = rm.style_module(_style_reg(), {"stability": 0.5, "stability_by_axis": [0.6, 0.4]}, sc)
    assert "chưa hiển thị trục" in none_stable["reasons"][0]
    all_stable = rm.style_module(_style_reg(), {"stability": 0.9, "stability_by_axis": [0.95, 0.85]}, sc)
    assert all_stable["status"] == "READY"
