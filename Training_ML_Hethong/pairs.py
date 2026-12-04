"""4a cho hai đội bất kỳ (TV6: "chọn hai đội -> xác suất thắng / hòa / thua và tỉ số").

Ý tưởng: không viết lại công thức đặc trưng. Mỗi cặp (đội nhà, đội khách) được thêm vào matches.csv như một trận
"sắp đá" giả định rồi chạy đúng hàm build_features của TV2 (Data integration and preprocessing/features.py).
Trong build_features, các trận sắp đá được tính SAU mọi trận đã đá và không cập nhật trạng thái của nhau, nên
đầu vào của một cặp giả định = trạng thái hiện tại của hai đội, giống hệt cách tính cho trận có trong lịch
(kiểm chứng: tests/test_system.py::test_pair_features_equal_scheduled_fixture, evaluate_system.py mục 1).

Kết quả: một bảng 20 x 19 = 380 cặp có thứ tự (A đá sân nhà gặp B khác B đá sân nhà gặp A), dùng cùng mô hình,
cùng quy tắc phục vụ (main / fallback, cờ chất lượng dữ liệu) và cùng ngưỡng kết luận như predictions.csv.

Giới hạn (ghi trong README mục 8):
  * trạng thái "hiện tại" = sau trận đã đá gần nhất; nếu trận thật diễn ra sau vài tuần, phong độ / Elo / thứ hạng
    lúc đó sẽ khác. evaluate_system.py mục 2 đo độ chính xác giảm bao nhiêu theo số ngày tính từ lúc chốt dữ liệu;
  * không có sân trung lập: Ngoại hạng Anh luôn có đội nhà, mô hình chỉ học trận có sân nhà;
  * chỉ cho 20 đội của mùa đang đá (đội ngoài giải không có phong độ, Elo, thứ hạng trong mùa).
"""
from __future__ import annotations

import importlib
import sys
from itertools import permutations

import numpy as np
import pandas as pd

import readiness_gate as rg

PREP_DIR = rg.PROJECT / "Data integration and preprocessing"
PAIR_PREFIX = "PAIR"


def features_module():
    """TV2's features.py (imported, never copied: one definition of every attribute)."""
    if str(PREP_DIR) not in sys.path:
        sys.path.insert(0, str(PREP_DIR))
    return importlib.import_module("features")


def current_clubs(matches: pd.DataFrame, season: str) -> pd.DataFrame:
    """club_id, team of the clubs in the running season (from its fixtures, played or not)."""
    s = matches[matches.season.eq(season)]
    clubs = pd.concat([s[["home_club_id", "home_team"]].set_axis(["club_id", "team"], axis=1),
                       s[["away_club_id", "away_team"]].set_axis(["club_id", "team"], axis=1)])
    return clubs.drop_duplicates("club_id").sort_values("team").reset_index(drop=True)


def reference_date(matches: pd.DataFrame) -> pd.Timestamp:
    """Date given to hypothetical fixtures: the next scheduled match day (else the day after the last played match).
    Only rest_days / form_age_days depend on it; neither is an input of the 4a models."""
    last = pd.to_datetime(matches.loc[matches.status.eq("played"), "date"]).max()
    up = pd.to_datetime(matches.loc[matches.status.ne("played"), "date"])
    up = up[up > last]
    return up.min() if len(up) else last + pd.Timedelta(days=1)


def pair_id(season: str, home: str, away: str) -> str:
    return f"{PAIR_PREFIX}_{season.replace('/', '_')}_{home}_{away}"


def synthetic_fixtures(matches: pd.DataFrame, pairs: list[tuple[str, str]], season: str,
                       date: pd.Timestamp) -> pd.DataFrame:
    """Rows shaped like matches.csv, status 'upcoming', no result and no match statistics."""
    name = current_clubs(matches, season).set_index("club_id").team
    unknown = sorted({c for p in pairs for c in p} - set(name.index))
    if unknown:
        raise ValueError(f"không phải đội của mùa {season}: {unknown}")
    if any(h == a for h, a in pairs):
        raise ValueError("một đội không thể gặp chính nó")
    home, away = [h for h, _ in pairs], [a for _, a in pairs]
    rows = pd.DataFrame({"match_id": [pair_id(season, h, a) for h, a in pairs], "season": season,
                         "date": date.strftime("%Y-%m-%d"), "status": "upcoming",
                         "home_club_id": home, "home_team": name.reindex(home).values,
                         "away_club_id": away, "away_team": name.reindex(away).values})
    for c in ("postponed", "provisional"):
        if c in matches:
            rows[c] = False
    return rows.reindex(columns=matches.columns)     # every other column (result, statistics, odds) stays empty


def pair_features(matches: pd.DataFrame, pairs: list[tuple[str, str]] | None = None, season: str | None = None,
                  date: pd.Timestamp | None = None) -> pd.DataFrame:
    """features.csv-shaped rows for the requested (home_club_id, away_club_id) pairs; all ordered pairs by default."""
    F = features_module()
    season = season or str(matches.season.max())
    if pairs is None:
        pairs = list(permutations(current_clubs(matches, season).club_id, 2))
    date = date if date is not None else reference_date(matches)
    synth = synthetic_fixtures(matches, pairs, season, date)
    out = F.build_features(pd.concat([matches, synth], ignore_index=True))
    out = out[out.match_id.str.startswith(PAIR_PREFIX + "_")].copy()
    out["ss"] = int(season[:4])
    return out


def frozen_features(matches: pd.DataFrame, cut: pd.Timestamp, season: str) -> pd.DataFrame:
    """Features of every match of `season` dated >= cut, using only results dated before cut (the state of the
    clubs on that day). Used to backtest predictions made far ahead (evaluate_system.py, m6_season.py)."""
    F = features_module()
    d = pd.to_datetime(matches.date)
    past = matches[matches.status.eq("played") & (d < cut)]
    rest = matches[matches.season.eq(season) & (d >= cut)].copy()
    rest["status"] = "upcoming"
    for c in ("home_goals", "away_goals", "result"):
        rest[c] = np.nan
    out = F.build_features(pd.concat([past, rest], ignore_index=True))
    return out[out.match_id.isin(rest.match_id)]


def top_scores(M: np.ndarray, k: int = 3) -> list[str]:
    """'1-1 (12%); 1-0 (11%); 2-1 (9%)' from each score matrix."""
    out = []
    for m in M:
        flat = np.argsort(m.ravel())[::-1][:k]
        out.append("; ".join(f"{i}-{j} ({m[i, j]:.0%})" for i, j in zip(*np.unravel_index(flat, m.shape))))
    return out


def predict_pairs(model: dict, data, gate, features_used: dict, pairs: list[tuple[str, str]] | None = None
                  ) -> pd.DataFrame:
    """Every ordered pair of the running season's clubs -> same outputs as predictions.csv (+ context for the web)."""
    import m4a_match
    feats = pair_features(data.matches, pairs, data.current_season)
    if feats.empty:
        return pd.DataFrame()
    out = m4a_match.predict_frame(model, feats, gate, features_used)
    played = data.matches[data.matches.status.eq("played")]
    out["data_as_of"] = str(pd.to_datetime(played.date).max().date())
    out["reference_date"] = out.date
    sched = data.matches[data.matches.status.ne("played")]
    key = dict(zip(zip(sched.home_club_id, sched.away_club_id), sched.match_id))
    out["scheduled_match_id"] = [key.get((h, a), "") for h, a in zip(out.home_club_id, out.away_club_id)]
    cols = ["home_club_id", "home_team", "away_club_id", "away_team", "conclusion", "conclusion_level", "confidence",
            "p_home", "p_draw", "p_away", "pred_result", "pred_home_goals", "pred_away_goals", "likeliest_score",
            "top_scores", "exp_home_goals", "exp_away_goals", "hist_fav_win_rate", "hist_fav_not_lose_rate", "hist_n",
            "key_factors", "model_variant", "data_quality_flag", "flag_detail",
            "home_elo", "away_elo", "home_position", "away_position", "home_form", "away_form",
            "h2h_matches", "h2h_home_points", "data_as_of", "reference_date", "scheduled_match_id"]
    out["home_elo"], out["away_elo"] = out.home_elo.round(1), out.away_elo.round(1)
    out["h2h_home_points"] = out.h2h_home_points.round(2)
    return out[cols].sort_values(["home_team", "away_team"]).reset_index(drop=True)
