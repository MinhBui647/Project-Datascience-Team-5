"""Tests of TV7's gate and serving logic.   Run from the project root:  python -m pytest "Training ML/tests" -q"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import predict  # noqa: E402
import readiness_gate as rg  # noqa: E402

SOURCE = {"elo_diff": "football_data", "diff_xg5": "understat"}
UP = pd.DataFrame({"elo_diff": [10.0, 20.0], "diff_xg5": [0.3, np.nan], "home_window_n5": [5, 2], "away_window_n5": [5, 5]})


# ---------------------------------------------------------------- serving gate (pure function)
def test_complete_fresh_match_uses_main_model():
    v, f, d = predict.serving_plan(UP.iloc[[0]], {"elo_diff"}, SOURCE, set(), [])
    assert (v, f) == (["main"], ["ok"])


def test_missing_feature_switches_to_fallback():
    v, f, d = predict.serving_plan(UP, {"elo_diff", "diff_xg5"}, SOURCE, set(), [])
    assert v == ["main", "fallback"] and f[1].startswith("fallback_model") and "diff_xg5" in d[1]


def test_stale_source_switches_every_match_to_fallback():
    v, f, d = predict.serving_plan(UP.iloc[[0]], {"elo_diff", "diff_xg5"}, SOURCE, {"understat"}, [])
    assert v == ["fallback"] and "understat" in d[0]


def test_short_form_window_is_low_confidence():
    v, f, d = predict.serving_plan(UP.iloc[[1]], {"elo_diff"}, SOURCE, set(), [])
    assert f == ["low_confidence"] and v == ["main"]


def test_model_using_rejected_feature_is_flagged_outdated():
    v, f, d = predict.serving_plan(UP.iloc[[0]], {"elo_diff"}, SOURCE, set(), ["hda:position_diff"])
    assert v == ["fallback"] and f == ["model_outdated"]


# ---------------------------------------------------------------- training gate on a copy of data/clean
HAS_DATA = (rg.READY / "readiness_report.json").exists()


@pytest.fixture
def clean_copy(tmp_path, monkeypatch):
    for name in ["features.csv", "source_freshness.json"]:
        shutil.copy2(rg.DATA_DIR / name, tmp_path / name)
    shutil.copytree(rg.READY, tmp_path / "readiness")
    monkeypatch.setattr(rg, "DATA_DIR", tmp_path)
    monkeypatch.setattr(rg, "READY", tmp_path / "readiness")
    return tmp_path


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_opens_on_published_data(clean_copy):
    gate = rg.load("train")
    assert gate.allowed("elo_diff", "hda") and not gate.allowed("position_diff", "hda")


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_closes_when_features_changed(clean_copy, capsys):
    with open(clean_copy / "features.csv", "ab") as fh:
        fh.write(b"\n")
    with pytest.raises(SystemExit) as e:
        rg.load("train")
    assert e.value.code == 2 and "TV4" in capsys.readouterr().out


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_closes_on_fail_and_names_the_owner(clean_copy, capsys):
    rep_file = clean_copy / "readiness" / "readiness_report.json"
    rep = json.loads(rep_file.read_text(encoding="utf-8"))
    rep["verdict"] = "FAIL"
    rep_file.write_text(json.dumps(rep), encoding="utf-8")
    issues = pd.DataFrame([{"code": "D6", "severity": "BLOCK", "owner": "TV2", "notify": "TV4,TV7",
                            "detail": "cột chưa có trong feature_spec.csv: ['cot_thu']", "action": "mô tả cột"}])
    issues.to_csv(clean_copy / "readiness" / "issues.csv", index=False)
    with pytest.raises(SystemExit) as e:
        rg.load("train")
    out = capsys.readouterr().out
    assert e.value.code == 2 and "Lỗi thuộc TV2" in out and "cot_thu" in out and "TV7 không cần sửa code" in out


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_works_on_colab_without_config_folder(clean_copy, monkeypatch, tmp_path):
    monkeypatch.setattr(rg, "CONFIG", tmp_path / "no_config_here")
    assert rg.load("train").splits["test_from"] == 2024


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_closes_when_splits_differ_from_eda(clean_copy, monkeypatch, tmp_path):
    (tmp_path / "cfg").mkdir()
    splits = json.loads((rg.CONFIG / "splits.json").read_text(encoding="utf-8"))
    (tmp_path / "cfg" / "splits.json").write_text(json.dumps({**splits, "test_from": 2023}), encoding="utf-8")
    monkeypatch.setattr(rg, "CONFIG", tmp_path / "cfg")
    with pytest.raises(SystemExit):
        rg.load("train")


def test_gate_closes_without_report(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(rg, "READY", tmp_path)
    with pytest.raises(SystemExit):
        rg.load("train")
    assert "TV4" in capsys.readouterr().out


def test_filter_keeps_only_allowed_features():
    reg = pd.DataFrame({"feature": ["elo_diff", "position_diff", "diff_ppg", "diff_xg5"],
                        "role": ["model_input"] * 4, "status": ["approved", "rejected", "conditional", "conditional"],
                        "target_scope": ["both", "none", "hda", "hda"],
                        "condition": ["", "", "CI chứa 0", "train_from>=2014/15"], "source": [""] * 4})
    gate = rg.Gate({}, reg, pd.DataFrame(), {})
    ok, cond, dropped = gate.filter(["elo_diff", "position_diff", "diff_ppg", "diff_xg5"], "hda")
    assert ok == ["elo_diff"] and cond == ["diff_ppg"] and set(dropped) == {"position_diff", "diff_xg5"}
