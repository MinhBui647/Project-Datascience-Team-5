"""Nạp dữ liệu cho Dashboard (TV6). CHỈ ĐỌC file của các thành viên khác, không ghi đè gì.

Đầu vào (xem docs/HANDOVER_TV6_TV8.md), được sinh ra sau khi chạy `python run_pipeline.py` ở thư mục gốc:
  clean/matches.csv                              lịch sử trận đấu
  clean/master_features.csv (hoặc features.csv)  đặc trưng trước trận (Elo, phong độ 5 trận, ...)
  clean/modeling_outputs/predictions_test.csv    dự đoán vs thực tế trên tập test
  clean/modeling_outputs/test_metrics.csv        chỉ số các mô hình
  clean/modeling_outputs/final_models.joblib     mô hình cuối (dùng ở dash_utils/predictor.py)
  link_analysis/results/*.csv                    kết quả Link Analysis (TV5)
"""
from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import streamlit as st

# dashboard/dash_utils/data_loader.py -> parents[2] = thư mục gốc repo
ROOT = Path(__file__).resolve().parents[2]
CLEAN_DIR = ROOT / "clean"
MODEL_OUT_DIR = CLEAN_DIR / "modeling_outputs"
LINK_DIR = ROOT / "link_analysis" / "results"

# Cho phép `import modeling...` (package của TV7) và unpickle final_models.joblib
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

RESULT_LABEL = {"H": "Chủ nhà thắng", "D": "Hòa", "A": "Khách thắng"}


def _require(path: Path) -> Path:
    if not path.exists():
        st.error(f"Thiếu file `{path.relative_to(ROOT)}`. Hãy chạy `python run_pipeline.py` ở thư mục gốc trước.")
        st.stop()
    return path


@st.cache_data(show_spinner=False)
def load_matches() -> pd.DataFrame:
    df = pd.read_csv(_require(CLEAN_DIR / "matches.csv"), low_memory=False)
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    return df.sort_values("date").reset_index(drop=True)


@st.cache_data(show_spinner=False)
def load_features() -> pd.DataFrame:
    path = CLEAN_DIR / "master_features.csv"
    if not path.exists():
        path = _require(CLEAN_DIR / "features.csv")
    df = pd.read_csv(path, low_memory=False)
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    return df.sort_values("date").reset_index(drop=True)


@st.cache_data(show_spinner=False)
def load_predictions_test() -> pd.DataFrame:
    df = pd.read_csv(_require(MODEL_OUT_DIR / "predictions_test.csv"))
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    df["correct"] = df["pred_result"] == df["true_result"]
    df["pred_score"] = df["pred_home_goals"].astype(str) + "-" + df["pred_away_goals"].astype(str)
    df["exact_score"] = df["pred_score"] == df["true_score"]
    return df.sort_values("date").reset_index(drop=True)


@st.cache_data(show_spinner=False)
def load_test_metrics() -> pd.DataFrame | None:
    path = MODEL_OUT_DIR / "test_metrics.csv"
    return pd.read_csv(path) if path.exists() else None


@st.cache_data(show_spinner=False)
def load_link(name: str) -> pd.DataFrame:
    """name: node_metrics_alltime | edges_alltime | node_metrics_by_season | notable_pairs"""
    return pd.read_csv(_require(LINK_DIR / f"{name}.csv"))


@st.cache_data(show_spinner=False)
def team_matches(matches: pd.DataFrame, team: str) -> pd.DataFrame:
    """Chuyển các trận của 1 đội sang dạng 'góc nhìn của đội': venue, opponent, gf, ga, kết quả W/D/L, điểm."""
    played = matches[matches["status"].eq("played")] if "status" in matches else matches
    home = played[played["home_team"] == team].assign(
        venue="Sân nhà", opponent=lambda d: d["away_team"], gf=lambda d: d["home_goals"], ga=lambda d: d["away_goals"])
    away = played[played["away_team"] == team].assign(
        venue="Sân khách", opponent=lambda d: d["home_team"], gf=lambda d: d["away_goals"], ga=lambda d: d["home_goals"])
    t = pd.concat([home, away])[["match_id", "date", "season", "venue", "opponent", "gf", "ga"]]
    t = t.sort_values("date").reset_index(drop=True)
    t["outcome"] = (t["gf"] > t["ga"]).map({True: "W", False: ""}).where(t["gf"] != t["ga"], "D")
    t.loc[t["gf"] < t["ga"], "outcome"] = "L"
    t["points"] = t["outcome"].map({"W": 3, "D": 1, "L": 0})
    t["points_roll5"] = t["points"].rolling(5, min_periods=1).mean()
    t["match_no_in_season"] = t.groupby("season").cumcount() + 1
    t["cum_points"] = t.groupby("season")["points"].cumsum()
    return t


def all_teams(matches: pd.DataFrame) -> list[str]:
    return sorted(set(matches["home_team"]) | set(matches["away_team"]))


def latest_season_teams(matches: pd.DataFrame) -> list[str]:
    last = matches["season"].max()
    m = matches[matches["season"] == last]
    return sorted(set(m["home_team"]) | set(m["away_team"]))
