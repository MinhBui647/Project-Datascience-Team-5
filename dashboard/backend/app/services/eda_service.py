"""Read-only descriptive EDA computed from the dashboard's current CSV snapshot.

The possession review rules match reports/eda_matches_features/audit.py. No
source value is overwritten and same-match statistics never become predictors.
"""
from __future__ import annotations

from functools import lru_cache
import json
from pathlib import Path
import threading
from typing import Any, Callable, TypeVar

import numpy as np
import pandas as pd

from ..core.store import DataStore, clean_float
from ..schemas.eda import EdaDiagnosticsResponse, EdaExplorerResponse, EdaFeaturesResponse

_T = TypeVar("_T")
_EDA_CACHE_LOCK = threading.Lock()
_EDA_CACHE_VERSION: str | None = None
_EDA_CACHE: dict[tuple[Any, ...], Any] = {}
_EDA_CACHE_MAX = 128


def _cached_eda(store: DataStore, key: tuple[Any, ...], compute: Callable[[], _T]) -> _T:
    """Cache read-only EDA responses per DataStore snapshot version."""
    global _EDA_CACHE_VERSION
    version = store.version
    with _EDA_CACHE_LOCK:
        if _EDA_CACHE_VERSION != version:
            _EDA_CACHE.clear()
            _EDA_CACHE_VERSION = version
        if key in _EDA_CACHE:
            return _EDA_CACHE[key]
    result = compute()
    with _EDA_CACHE_LOCK:
        if _EDA_CACHE_VERSION == version:
            if len(_EDA_CACHE) >= _EDA_CACHE_MAX and key not in _EDA_CACHE:
                _EDA_CACHE.pop(next(iter(_EDA_CACHE)))
            _EDA_CACHE[key] = result
    return result


FEATURES = [
    ("elo_diff", "Chênh lệch sức mạnh Elo", "Sức mạnh"),
    ("position_diff", "Chênh lệch thứ hạng", "Sức mạnh"),
    ("diff_points5", "Chênh lệch điểm 5 trận", "Phong độ"),
    ("diff_goals_for5", "Chênh lệch bàn ghi 5 trận", "Phong độ"),
    ("diff_goals_against5", "Chênh lệch bàn thua 5 trận", "Phong độ"),
    ("diff_ppg", "Chênh lệch điểm/trận từ đầu mùa", "Phong độ"),
    ("diff_xg5", "Chênh lệch xG 5 trận", "Chất lượng cơ hội"),
    ("diff_xga5", "Chênh lệch xGA 5 trận", "Chất lượng cơ hội"),
    ("diff_shots_on_target5", "Chênh lệch sút trúng đích 5 trận", "Chất lượng cơ hội"),
    ("diff_big_chances5", "Chênh lệch cơ hội lớn 5 trận", "Chất lượng cơ hội"),
    ("diff_possession5", "Chênh lệch kiểm soát bóng 5 trận", "Phong cách"),
    ("diff_box_touches5", "Chênh lệch chạm bóng vòng cấm 5 trận", "Phong cách"),
    ("diff_xgot5", "Chênh lệch xGOT 5 trận", "Chất lượng cú sút"),
    ("h2h_home_points", "Điểm lịch sử đối đầu của chủ nhà", "Đối đầu"),
    ("h2h_home_goal_diff", "Hiệu số lịch sử đối đầu", "Đối đầu"),
    ("home_rest_days", "Khoảng cách EPL của chủ nhà", "Lịch quan sát"),
    ("away_rest_days", "Khoảng cách EPL của đội khách", "Lịch quan sát"),
]
CORRELATION_FEATURES = [
    "elo_diff", "diff_points5", "diff_ppg", "diff_goals_for5", "diff_xg5",
    "diff_possession5", "position_diff", "h2h_home_points",
]
COVERAGE_METRICS = [
    ("Bàn thắng", "home_goals", "away_goals"),
    ("Sút trúng đích", "home_shots_on_target", "away_shots_on_target"),
    ("xG · Understat", "home_xg", "away_xg"),
    ("Kiểm soát bóng", "home_possession", "away_possession"),
    ("Cơ hội lớn", "home_big_chances", "away_big_chances"),
    ("Chạm bóng vòng cấm", "home_touches_opp_box", "away_touches_opp_box"),
    ("xGOT", "home_fm_xgot", "away_fm_xgot"),
]


@lru_cache(maxsize=1)
def _catalogue_metadata() -> dict:
    """Ship descriptive metadata with code; never load report artifacts at runtime."""
    return json.loads(Path(__file__).with_name("eda_catalogue.json").read_text(encoding="utf-8"))


def _feature_groups(records: list[dict]) -> list[dict]:
    summaries = []
    for group in dict.fromkeys(row["group"] for row in records):
        members = [row for row in records if row["group"] == group]
        candidates = [row for row in members if row["rho_goal_diff"] is not None]
        strongest = max(candidates, key=lambda row: abs(row["rho_goal_diff"])) if candidates else None
        summaries.append(dict(group=group, n_features=len(members),
            coverage_pct=round(sum(row["coverage_pct"] for row in members) / len(members), 2),
            strongest_feature=strongest["label"] if strongest else None,
            strongest_rho=strongest["rho_goal_diff"] if strongest else None))
    return summaries


def _num(frame: pd.DataFrame, column: str) -> pd.Series:
    values = frame[column] if column in frame else pd.Series(np.nan, index=frame.index)
    return pd.to_numeric(values, errors="coerce").replace([np.inf, -np.inf], np.nan)


def _matches(store: DataStore, snapshot_date: str | None) -> tuple[pd.DataFrame, str | None]:
    snapshot_date = (snapshot_date or "").strip() or None
    frame = store.matches.copy()
    if "status" in frame:
        frame = frame.loc[frame.status.eq("played")]
    frame = frame.loc[_num(frame, "home_goals").notna() & _num(frame, "away_goals").notna()]
    if snapshot_date:
        try:
            cutoff = pd.Timestamp(snapshot_date).normalize()
            if pd.isna(cutoff) or cutoff.tzinfo is not None:
                raise ValueError
        except (TypeError, ValueError):
            raise ValueError("snapshot_date phải là ngày hợp lệ, dạng YYYY-MM-DD.") from None
        frame = frame.loc[pd.to_datetime(frame.date, errors="coerce").dt.normalize().le(cutoff)]
        snapshot_date = cutoff.date().isoformat()
    return frame.sort_values(["date", "match_id"]), snapshot_date


def _select(frame: pd.DataFrame, season: str | None) -> tuple[pd.DataFrame, str]:
    selected = season or "all"
    if selected != "all" and selected not in set(frame.season):
        raise ValueError(f"Không có dữ liệu mùa {selected} trong phạm vi quan sát.")
    return (frame if selected == "all" else frame.loc[frame.season.eq(selected)]), selected


def _complete(frame: pd.DataFrame) -> bool:
    teams = pd.concat([frame.home_team, frame.away_team]).value_counts()
    return bool(
        len(frame) == 380 and frame.match_id.nunique() == 380
        and len(teams) == 20 and teams.eq(38).all()
        and frame.home_team.value_counts().eq(19).all()
        and frame.away_team.value_counts().eq(19).all()
        and not frame.duplicated(["home_team", "away_team"]).any()
        and not frame.home_team.eq(frame.away_team).any()
    )


def _disputed(frame: pd.DataFrame) -> pd.Series:
    # Reviewed exact readings; a corrected source value ceases to be excluded.
    home, away = _num(frame, "home_possession"), _num(frame, "away_possession")
    return (
        (frame.match_id.eq("EPL_2013_2014_ARS_LIV") & home.eq(84) & away.eq(16))
        | (frame.match_id.eq("EPL_2015_2016_NEW_TOT") & home.eq(3) & away.eq(97))
    )


def _possession_valid(frame: pd.DataFrame) -> pd.Series:
    home, away = _num(frame, "home_possession"), _num(frame, "away_possession")
    # Lower bound 10 reproduces the documented report's plausibility filter.
    return home.between(10, 100) & away.between(10, 100) & (home + away - 100).abs().le(1) & ~_disputed(frame)


def _team_rows(frame: pd.DataFrame) -> pd.DataFrame:
    valid = _possession_valid(frame)
    sides = []
    for side, opponent, venue in [("home", "away", "home"), ("away", "home", "away")]:
        own_goals, opp_goals = _num(frame, f"{side}_goals"), _num(frame, f"{opponent}_goals")
        sides.append(pd.DataFrame({
            "match_id": frame.match_id, "date": frame.date, "season": frame.season,
            "team": frame[f"{side}_team"], "venue": venue,
            "possession": _num(frame, f"{side}_possession").where(valid),
            "xg": _num(frame, f"{side}_xg").where(lambda x: x.ge(0)),
            "goals_for": own_goals, "won": own_goals.gt(opp_goals),
        }))
    return pd.concat(sides, ignore_index=True)


def _rho(x: pd.Series, y: pd.Series) -> float | None:
    pairs = pd.concat([x.rename("x"), y.rename("y")], axis=1).dropna()
    if len(pairs) < 3 or pairs.x.nunique() < 2 or pairs.y.nunique() < 2:
        return None
    return clean_float(pairs.x.corr(pairs.y, method="spearman"), 4)


def _elo_outcomes(data: pd.DataFrame, target: pd.Series) -> list[dict]:
    """Describe observed outcomes in fixed pre-match home-minus-away Elo bands."""
    elo = _num(data, "elo_diff")
    eligible = elo.notna() & target.notna()
    labels = ["≤ −100", "(−100; −25]", "(−25; 25]", "(25; 100]", "> 100"]
    bands = pd.cut(elo, [-np.inf, -100, -25, 25, 100, np.inf], labels=labels, right=True)
    rows = []
    for label in labels:
        values = target.loc[eligible & bands.eq(label)]
        rows.append(dict(label=label, n_matches=len(values),
            home_win_pct=clean_float(values.gt(0).mean() * 100, 2),
            draw_pct=clean_float(values.eq(0).mean() * 100, 2),
            away_win_pct=clean_float(values.lt(0).mean() * 100, 2),
            avg_goal_diff=clean_float(values.mean(), 3)))
    return rows


def _conditional_comparisons(data: pd.DataFrame, target: pd.Series) -> tuple[list[dict], list[str]]:
    """Reuse scoped tercile cuts before/after restricting the same rows by Elo."""
    elo = _num(data, "elo_diff")
    labels = {name: label for name, label, _ in FEATURES}
    comparisons, notes = [], []
    for name in ["diff_points5", "h2h_home_points", "diff_xg5"]:
        values = _num(data, name)
        eligible = elo.notna() & values.notna() & target.notna()
        sample = values.loc[eligible]
        if sample.empty:
            notes.append(f"Chưa vẽ so sánh {labels[name]}: không có trận đồng thời đủ Elo, chỉ số này và tỷ số trong phạm vi đã chọn.")
            continue
        low, high = [float(value) for value in sample.quantile([1 / 3, 2 / 3])]
        if low >= high:
            notes.append(f"Chưa tách nhóm {labels[name]}: hai ngưỡng phân vị 1/3 và 2/3 trùng nhau ({low:g}); không tạo nhóm thấp/cao chồng lấn.")
            continue
        low_group = eligible & values.le(low)
        high_group = eligible & values.ge(high)
        balanced = elo.abs().le(50)
        row = dict(feature=name, label=labels[name], low_threshold=low, high_threshold=high)
        for scope, within in [("all", eligible), ("balanced", eligible & balanced)]:
            for group, selected in [("low", low_group & within), ("high", high_group & within)]:
                goals = target.loc[selected]
                row[f"{scope}_{group}_n"] = int(selected.sum())
                row[f"{scope}_{group}_home_pct"] = clean_float(goals.gt(0).mean() * 100, 2)
                row[f"{scope}_{group}_elo_mean"] = clean_float(elo.loc[selected].mean(), 2)
        comparisons.append(row)
    return comparisons, notes


def _evidence_number(value) -> str:
    number = clean_float(value)
    return "thiếu" if number is None else f"{number:g}"


def _anomaly_evidence(key: str, row: pd.Series, duplicate_counts: pd.Series) -> list[str]:
    """Show actual readings and the violated relation, rather than a generic warning."""
    evidence = []
    if key in {"possession_source", "possession_range"}:
        home, away = [clean_float(row.get(f"{side}_possession")) for side in ["home", "away"]]
        total = home + away if home is not None and away is not None else None
        evidence.append(f"Chủ nhà {_evidence_number(home)}% · khách {_evidence_number(away)}% · tổng {_evidence_number(total)}%.")
        if key == "possession_source":
            reference = {"EPL_2013_2014_ARS_LIV": (54, 46), "EPL_2015_2016_NEW_TOT": (39, 61)}.get(str(row.match_id))
            if reference:
                evidence.append(f"Số đọc nguồn đối chiếu đã ghi nhận: chủ nhà {reference[0]}% · khách {reference[1]}%.")
        else:
            for label, value in [("Chủ nhà", home), ("Khách", away)]:
                if value is not None and not 10 <= value <= 100:
                    evidence.append(f"{label}: {_evidence_number(value)}% ngoài khoảng [10%; 100%].")
            if total is not None and abs(total - 100) > 1:
                evidence.append(f"Độ lệch tổng so với 100%: {_evidence_number(abs(total - 100))} điểm % > 1 điểm %.")
    elif key in {"shots", "shot_components", "zero_shot_components"}:
        for side, label in [("home", "Chủ nhà"), ("away", "Khách")]:
            total = clean_float(row.get(f"{side}_shots"))
            label = f"{label} ({row.get(f'{side}_team', '')})"
            if key == "shots":
                on_target = clean_float(row.get(f"{side}_shots_on_target"))
                if total is not None and on_target is not None and on_target > total:
                    evidence.append(f"{label}: sút trúng đích {_evidence_number(on_target)} > tổng sút {_evidence_number(total)}.")
            else:
                inside, outside = [clean_float(row.get(f"{side}_shots_{area}_box")) for area in ["inside", "outside"]]
                if all(value is not None for value in [inside, outside, total]):
                    if key == "shot_components" and inside + outside > total:
                        evidence.append(f"{label}: trong vòng cấm {_evidence_number(inside)} + ngoài vòng cấm {_evidence_number(outside)} = {_evidence_number(inside + outside)} > tổng sút {_evidence_number(total)}.")
                    elif key == "zero_shot_components" and inside == 0 and outside == 0 and total > 0:
                        evidence.append(f"{label}: trong vòng cấm 0 + ngoài vòng cấm 0 = 0; tổng sút {_evidence_number(total)} > 0.")
    elif key == "negative":
        for side, label in [("home", "Chủ nhà"), ("away", "Khách")]:
            for name, metric in [("goals", "bàn thắng"), ("xg", "xG"), ("shots", "tổng sút")]:
                value = clean_float(row.get(f"{side}_{name}"))
                if value is not None and value < 0:
                    evidence.append(f"{label}: {metric} ({side}_{name}) = {_evidence_number(value)} < 0.")
    elif key == "duplicate":
        evidence.append(f"match_id = {row.match_id}; xuất hiện {int(duplicate_counts.get(row.match_id, 0))} dòng trong phạm vi đã chọn.")
    elif key == "goal_burst":
        home, away = [clean_float(row.get(f"{side}_goals")) for side in ["home", "away"]]
        evidence.append(f"Bàn chủ nhà {_evidence_number(home)} + bàn khách {_evidence_number(away)} = {_evidence_number(home + away)} bàn ≥ 7.")
    elif key == "attendance":
        flag = row.get("attendance_imputed")
        flag_text = "thiếu" if pd.isna(flag) else str(flag)
        evidence.append(f"Khán giả = {_evidence_number(row.get('attendance'))}; attendance_imputed = {flag_text}.")
    return evidence


def get_eda_explorer(store: DataStore, season: str | None = None, team: str | None = None,
                     venue: str = "all", snapshot_date: str | None = None) -> EdaExplorerResponse:
    norm_snapshot = (snapshot_date or "").strip() or None
    key = ("explorer", season or "all", team or "", venue, norm_snapshot)
    return _cached_eda(store, key, lambda: _compute_eda_explorer(store, season, team, venue, norm_snapshot))


def _compute_eda_explorer(store: DataStore, season: str | None = None, team: str | None = None,
                          venue: str = "all", snapshot_date: str | None = None) -> EdaExplorerResponse:
    frame, snapshot_date = _matches(store, snapshot_date)
    selected, season = _select(frame, season)
    if venue not in {"all", "home", "away"}:
        raise ValueError("venue phải là all, home hoặc away.")
    teams = sorted(set(frame.home_team) | set(frame.away_team))
    team = team or ("Arsenal" if "Arsenal" in teams else (teams[0] if teams else ""))
    if team and team not in teams:
        raise ValueError(f"Không tìm thấy CLB '{team}' trong phạm vi quan sát.")
    seasons = []
    for name, sub in frame.groupby("season", sort=True):
        hp, dp, ap = [(sub.result.eq(result).mean() * 100) for result in "HDA"]
        hg, ag = _num(sub, "home_goals").mean(), _num(sub, "away_goals").mean()
        seasons.append(dict(season=str(name), n_matches=len(sub), expected_matches=380, complete=_complete(sub),
                            home_win_pct=round(hp, 2), draw_pct=round(dp, 2), away_win_pct=round(ap, 2),
                            avg_home_goals=round(hg, 3), avg_away_goals=round(ag, 3),
                            avg_total_goals=round(hg + ag, 3), home_adv_pct=round(hp - ap, 2)))
    scores = selected.groupby(["home_goals", "away_goals"]).size()
    if len(selected):
        max_score = max(int(selected.home_goals.max()), int(selected.away_goals.max()))
        cells = [dict(home_goals=h, away_goals=a, count=int(scores.get((h, a), 0)),
                      pct=round(100 * scores.get((h, a), 0) / len(selected), 2))
                 for h in range(max_score + 1) for a in range(max_score + 1)]
    else:
        cells = []
    total_goals = (_num(selected, "home_goals") + _num(selected, "away_goals")).value_counts()
    bins = [dict(goals=g, count=int(total_goals.get(g, 0)),
                 pct=round(100 * total_goals.get(g, 0) / max(len(selected), 1), 2))
            for g in range(int(total_goals.index.max()) + 1)] if len(total_goals) else []
    history_frame = frame if season == "all" else frame.loc[frame.season.le(season)]
    history = _team_rows(history_frame)
    club_history = history.loc[history.team.eq(team)]
    possession_seasons = []
    for (name, side), sub in club_history.groupby(["season", "venue"], sort=True):
        paired = sub.dropna(subset=["possession", "xg"])
        possession_seasons.append(dict(season=str(name), venue=side, n_total=len(sub),
            n_valid=int(sub.possession.notna().sum()), possession=clean_float(sub.possession.mean(), 2),
            xg=clean_float(paired.xg.mean(), 3), n_paired=len(paired)))
    rows = _team_rows(selected)
    if venue != "all":
        rows = rows.loc[rows.venue.eq(venue)]
    paired = rows.dropna(subset=["possession", "xg"])
    scatter = [dict(team=str(t), season=str(s), possession=round(sub.possession.mean(), 2),
                    xg=round(sub.xg.mean(), 3), n=len(sub))
               for (t, s), sub in paired.groupby(["team", "season"], sort=True)]
    club = rows.loc[rows.team.eq(team)]
    club_pairs = club.dropna(subset=["possession", "xg"])
    return EdaExplorerResponse(
        season=season, team=team, venue=venue, snapshot_date=snapshot_date,
        total_matches=len(selected), complete_seasons=sum(s["complete"] for s in seasons), seasons=seasons,
        score_cells=cells, goal_distribution=bins, possession_by_season=possession_seasons,
        possession_scatter=scatter,
        club=dict(team=team, n_matches=len(club), n_possession=int(club.possession.notna().sum()),
                  n_paired=len(club_pairs), possession=clean_float(club.possession.mean(), 2),
                  xg=clean_float(club_pairs.xg.mean(), 3), goals_for=clean_float(club.goals_for.mean(), 3),
                  win_pct=clean_float(club.won.mean() * 100, 2),
                  possession_xg_rho=_rho(club_pairs.possession, club_pairs.xg)),
        notes=["Chỉ có Premier League; không suy rộng thành so sánh giữa các giải.",
               "Tỷ số và tổng bàn dùng toàn bộ trận của mùa được chọn; sân áp dụng cho phân tích CLB và scatter.",
               "Kiểm soát bóng: hai phía 10–100%, tổng lệch tối đa 1 điểm %, loại đúng 2 số đọc đã đối chiếu nếu còn tồn tại.",
               "xG và scatter chỉ tính các đội–trận có đồng thời kiểm soát bóng hợp lệ và xG Understat; n là số cặp thực tế.",
               "Liên hệ kiểm soát bóng–xG là mô tả cùng trận; không xác nhận nhân quả hoặc giá trị dự báo trước trận."])


def get_eda_diagnostics(store: DataStore, season: str | None = None,
                        snapshot_date: str | None = None) -> EdaDiagnosticsResponse:
    norm_snapshot = (snapshot_date or "").strip() or None
    key = ("diagnostics", season or "all", norm_snapshot)
    return _cached_eda(store, key, lambda: _compute_eda_diagnostics(store, season, norm_snapshot))


def _compute_eda_diagnostics(store: DataStore, season: str | None = None,
                             snapshot_date: str | None = None) -> EdaDiagnosticsResponse:
    frame, snapshot_date = _matches(store, snapshot_date)
    selected, season = _select(frame, season)
    seasons, coverage = [], []
    for name, sub in frame.groupby("season", sort=True):
        seasons.append(dict(season=str(name), n_matches=len(sub), expected_matches=380, complete=_complete(sub)))
        for label, home, away in COVERAGE_METRICS:
            valid = _possession_valid(sub) if label == "Kiểm soát bóng" else _num(sub, home).notna() & _num(sub, away).notna()
            count = int(valid.sum())
            coverage.append(dict(season=str(name), metric=label, n_valid=count, n_total=len(sub),
                                 coverage_pct=round(count / max(len(sub), 1) * 100, 2)))
    pos_present = _num(selected, "home_possession").notna() & _num(selected, "away_possession").notna()
    valid = _possession_valid(selected)
    shot_disagreement = pd.Series(False, index=selected.index)
    shot_components = pd.Series(False, index=selected.index)
    zero_components = pd.Series(False, index=selected.index)
    shots_checked = pd.Series(False, index=selected.index)
    components_checked = pd.Series(False, index=selected.index)
    for side in ["home", "away"]:
        on_target = _num(selected, f"{side}_shots_on_target")
        total_shots = _num(selected, f"{side}_shots")
        shots_checked |= on_target.notna() & total_shots.notna()
        shot_disagreement |= on_target.gt(total_shots)
        inside, outside, total = [_num(selected, f"{side}_{field}") for field in ["shots_inside_box", "shots_outside_box", "shots"]]
        components_checked |= inside.notna() & outside.notna() & total.notna()
        shot_components |= (inside + outside).gt(total)
        zero_components |= inside.eq(0) & outside.eq(0) & total.gt(0)
    negative = pd.Series(False, index=selected.index)
    negative_checked = pd.Series(False, index=selected.index)
    for column in ["home_goals", "away_goals", "home_xg", "away_xg", "home_shots", "away_shots"]:
        values = _num(selected, column)
        negative |= values.lt(0)
        negative_checked |= values.notna()
    attendance_flag = selected.get("attendance_imputed", pd.Series(pd.NA, index=selected.index))
    imputed = attendance_flag.astype(str).str.strip().str.lower().isin(["true", "1", "1.0"])
    source_checked = selected.match_id.isin(["EPL_2013_2014_ARS_LIV", "EPL_2015_2016_NEW_TOT"])
    goals_checked = _num(selected, "home_goals").notna() & _num(selected, "away_goals").notna()
    retained = "Giữ nguyên dòng và số đọc gốc; cờ này không tự sửa hoặc loại trận khỏi EDA."
    possession_handling = "Giữ nguyên dữ liệu gốc; loại cặp khỏi biểu đồ kiểm soát bóng và mẫu kiểm soát bóng–xG, vẫn giữ trận ở phân tích tỷ số."
    criteria = {
        "possession_source": dict(n_checked=int(source_checked.sum()),
            rule="Chỉ xét 2 match_id đã có ghi chú đối chiếu lịch sử: ARS–LIV 2013/14 (84/16 so với 54/46), NEW–TOT 2015/16 (3/97 so với 39/61). Chỉ gắn cờ khi số đọc hiện tại còn đúng cặp bị ghi nhận.",
            impact="Hai trường hợp đã biết có thể kéo lệch trung bình và liên hệ kiểm soát bóng–xG; đây không phải kiểm toán đối chiếu nguồn trên toàn bộ trận.",
            handling=possession_handling),
        "possession_range": dict(n_checked=int(pos_present.sum()),
            rule="Có đủ hai phía; gắn cờ nếu một phía ngoài [10%; 100%] hoặc |nhà + khách − 100%| > 1 điểm %. Không đếm lại các số đọc đã gắn cờ đối chiếu nguồn.",
            impact="Cặp không đạt bộ lọc có thể làm sai trung bình kiểm soát bóng và scatter với xG; ngưỡng này là quy tắc EDA, không tự chứng minh nguồn sai.",
            handling=possession_handling),
        "shots": dict(n_checked=int(shots_checked.sum()),
            rule="Ít nhất một phía có đồng thời sút trúng đích và tổng sút. Gắn cờ nếu sút trúng đích > tổng sút ở bất kỳ phía đủ số liệu nào.",
            impact="Quan hệ giữa hai thống kê sút không nhất quán; có thể ảnh hưởng diễn giải hiệu suất dứt điểm.", handling=retained),
        "shot_components": dict(n_checked=int(components_checked.sum()),
            rule="Ít nhất một phía có đủ sút trong vòng cấm, ngoài vòng cấm và tổng sút. Gắn cờ nếu trong + ngoài > tổng ở bất kỳ phía đủ số liệu nào.",
            impact="Thành phần FotMob và tổng sút FD có thể khác định nghĩa hoặc cách ghi nhận; việc cộng trực tiếp dễ dẫn tới diễn giải sai.", handling=retained),
        "zero_shot_components": dict(n_checked=int(components_checked.sum()),
            rule="Ít nhất một phía có đủ cả ba chỉ số. Gắn cờ nếu sút trong = 0, ngoài = 0 nhưng tổng sút > 0 ở phía đó.",
            impact="Giá trị 0 ở thành phần có thể phản ánh nguồn chưa đầy đủ; không nên diễn giải ngay là đội không sút trong/ngoài vòng cấm.", handling=retained),
        "negative": dict(n_checked=int(negative_checked.sum()),
            rule="Có ít nhất một giá trị hữu hạn trong 6 cột bàn thắng, xG Understat và tổng sút của hai phía. Gắn cờ nếu bất kỳ giá trị nào < 0.",
            impact="Giá trị ngoài miền ý nghĩa có thể làm lệch tổng, trung bình và liên hệ giữa thống kê.",
            handling="Không tự sửa hoặc xóa trận do cờ này. Bộ lọc xG ≥ 0 có sẵn vẫn áp dụng riêng cho mẫu kiểm soát bóng–xG."),
        "duplicate": dict(n_checked=len(selected),
            rule="Kiểm tra match_id trên mọi dòng; gắn cờ tất cả dòng có mã xuất hiện từ 2 lần trở lên, không chỉ dòng lặp sau dòng đầu.",
            impact="Có thể đếm trận nhiều lần và phá vỡ phép ghép một–một giữa trận đấu với đặc trưng.",
            handling="Giữ dòng và cờ ở khu kiểm định; API đặc trưng dừng phép ghép nếu mã bị lặp. Không tự gộp hoặc xóa dòng."),
        "goal_burst": dict(n_checked=int(goals_checked.sum()),
            rule="Có đủ bàn thắng hai phía; gắn mốc mô tả khi bàn nhà + bàn khách ≥ 7.",
            impact="Cho thấy đuôi phân phối bàn thắng và các trận đáng xem lại; nhiều bàn không đồng nghĩa dữ liệu lỗi.", handling=retained),
        "attendance": dict(n_checked=int(attendance_flag.notna().sum()),
            rule="Có cờ attendance_imputed không thiếu (False cũng là giá trị đã kiểm tra). Gắn cờ khi giá trị là True hoặc 1.",
            impact="Số khán giả được điền có thể ảnh hưởng so sánh theo khán giả; số 0 được điền không đồng nghĩa chắc chắn không có khán giả.",
            handling="Giữ số khán giả và cờ gốc trong dữ liệu; không tự sửa, xóa hay suy diễn thành khán giả quan sát thực tế."),
    }
    definitions = [
        ("possession_source", "Kiểm soát bóng cần đối chiếu", _disputed(selected), "warning", "Số đọc khác với nguồn đối chiếu đã ghi trong kiểm toán; giữ nguyên dữ liệu gốc, loại khỏi biểu đồ kiểm soát bóng."),
        ("possession_range", "Kiểm soát bóng ngoài bộ lọc", pos_present & ~valid & ~_disputed(selected), "warning", "Cặp có giá trị ngoài 10–100% hoặc tổng lệch quá 1 điểm phần trăm; không tự động sửa."),
        ("shots", "Sút trúng đích vượt tổng sút", shot_disagreement, "warning", "Cần kiểm tra tính nhất quán giữa nguồn thống kê; không mặc nhiên khẳng định trận đấu sai."),
        ("shot_components", "Số sút lệch giữa các nguồn", shot_components, "warning", "Tổng cú sút trong/ngoài vòng cấm vượt tổng sút; cần đối chiếu định nghĩa và nguồn FD/FotMob."),
        ("zero_shot_components", "Thành phần sút bằng 0", zero_components, "warning", "Cú sút trong/ngoài vòng cấm cùng bằng 0 trong khi tổng sút FD dương; cần kiểm tra độ đầy đủ giữa nguồn."),
        ("negative", "Chỉ số đếm hoặc xG âm", negative, "warning", "Giá trị âm ở bàn thắng, tổng sút hoặc xG cần đối chiếu nguồn."),
        ("duplicate", "Mã trận lặp", selected.match_id.duplicated(keep=False), "warning", "Đếm các dòng cùng mã, cần giải quyết trước phép ghép một–một."),
        ("goal_burst", "Trận có từ 7 bàn", (_num(selected, "home_goals") + _num(selected, "away_goals")).ge(7), "info", "Đuôi phân phối bàn thắng: sự kiện hiếm để khám phá, không phải lỗi dữ liệu."),
        ("attendance", "Khán giả có cờ điền dữ liệu", imputed, "info", "Giá trị được đánh dấu attendance_imputed; không đồng nhất với số khán giả đã quan sát."),
    ]
    anomalies = []
    duplicate_counts = selected.match_id.value_counts(dropna=False)
    for key, label, mask, severity, description in definitions:
        samples = [dict(match_id=str(row.match_id), date=str(row.date), home_team=str(row.home_team),
                        away_team=str(row.away_team), detail=f"{_evidence_number(row.home_goals)}–{_evidence_number(row.away_goals)}",
                        evidence=_anomaly_evidence(key, row, duplicate_counts))
                   for _, row in selected.loc[mask].head(8).iterrows()]
        anomalies.append(dict(key=key, label=label, count=int(mask.sum()), severity=severity,
                              description=description, samples=samples, **criteria[key]))
    return EdaDiagnosticsResponse(season=season, snapshot_date=snapshot_date, n_matches=len(selected),
        seasons=seasons, metrics=[m[0] for m in COVERAGE_METRICS], coverage=coverage, anomalies=anomalies,
        possession_valid=int(valid.sum()), possession_excluded=int((pos_present & ~valid).sum()),
        notes=["Heatmap mô tả toàn bộ lịch sử trong snapshot; bộ lọc mùa áp dụng cho đếm bất thường và số trận bên trên.",
               "Mùa đủ cần 380 mã trận duy nhất, 20 đội, mỗi đội 38 trận (19 nhà/19 khách), mỗi cặp có hướng đúng một lần.",
               "Độ phủ là số trận có đồng thời hai phía / số trận quan sát; ô thiếu không được điền 0.",
               "n_checked là số dòng đủ dữ liệu để xét từng tiêu chí (ít nhất một phía khi phù hợp), không phải luôn là toàn bộ trận. 0 cờ trên 0 dòng đủ dữ liệu không có nghĩa kiểm tra đã đạt.",
               "Các nhóm cờ có thể trùng trận; không cộng tổng nhóm thành số trận lỗi. Không xóa hay sửa dữ liệu nguồn."])


def get_eda_features(store: DataStore, season: str | None = None,
                     snapshot_date: str | None = None) -> EdaFeaturesResponse:
    norm_snapshot = (snapshot_date or "").strip() or None
    key = ("features", season or "all", norm_snapshot)
    return _cached_eda(store, key, lambda: _compute_eda_features(store, season, norm_snapshot))


def _compute_eda_features(store: DataStore, season: str | None = None,
                          snapshot_date: str | None = None) -> EdaFeaturesResponse:
    frame, snapshot_date = _matches(store, snapshot_date)
    selected, season = _select(frame, season)
    source = store.master_features
    metadata = _catalogue_metadata()
    catalogue_definitions = metadata["features"]
    # Join labels from matches, never trust a separately ordered feature table.
    feature_columns = [name for name, _, _ in FEATURES if name in source]
    catalogue_columns = [row["feature"] for row in catalogue_definitions if row["feature"] in source]
    joined_columns = list(dict.fromkeys([*feature_columns, *catalogue_columns]))
    source_scoped = source.loc[source.match_id.isin(selected.match_id)]
    if source_scoped.match_id.duplicated().any() or selected.match_id.duplicated().any():
        raise ValueError("Mã trận bị lặp; cần kiểm tra trước khi đánh giá đặc trưng.")
    data = selected[["match_id", "home_goals", "away_goals"]].merge(
        source_scoped[["match_id", *joined_columns]], on="match_id", how="left", validate="one_to_one")
    target = _num(data, "home_goals") - _num(data, "away_goals")
    numeric = pd.DataFrame({name: _num(data, name) for name in feature_columns}, index=data.index)
    common_mask = numeric.notna().all(axis=1) if feature_columns else pd.Series(False, index=data.index)
    records = []
    for name, label, group in FEATURES:
        if name not in feature_columns:
            continue
        values = numeric[name]
        records.append(dict(feature=name, label=label, group=group, n_valid=int(values.notna().sum()),
            coverage_pct=round(100 * values.notna().sum() / max(len(data), 1), 2),
            rho_goal_diff=_rho(values, target), rho_common=_rho(values[common_mask], target[common_mask])))
    catalogue = []
    numeric_values: dict[str, pd.Series] = {}
    for definition in catalogue_definitions:
        name = definition["feature"]
        is_numeric = definition["numeric"]
        if is_numeric:
            values = numeric[name] if name in numeric else _num(data, name)
            numeric_values[name] = values
            n_valid = int(values.notna().sum())
            rho = _rho(values, target)
            rho_common = _rho(values[common_mask], target[common_mask])
        else:
            values = data[name] if name in data else pd.Series(pd.NA, index=data.index)
            n_valid = int((values.notna() & values.astype("string").str.strip().ne("").fillna(False)).sum())
            rho = rho_common = None
        catalogue.append(dict(**definition, available=name in source, n_valid=n_valid,
            coverage_pct=round(100 * n_valid / max(len(data), 1), 2),
            rho_goal_diff=rho, rho_common=rho_common))
    labels = {row["feature"]: row["label"] for row in catalogue_definitions}
    correlation_features = [dict(feature=name, label=labels[name]) for name in CORRELATION_FEATURES]
    matrix = []
    for x_name in CORRELATION_FEATURES:
        x_values = numeric_values[x_name]
        for y_name in CORRELATION_FEATURES:
            y_values = numeric_values[y_name]
            available = x_values.notna() & y_values.notna()
            common_pair = common_mask & available
            matrix.append(dict(x=x_name, y=y_name,
                rho_available=_rho(x_values, y_values), n_available=int(available.sum()),
                rho_common=_rho(x_values[common_pair], y_values[common_pair]), n_common=int(common_pair.sum())))
    elo_outcomes = _elo_outcomes(data, target)
    comparisons, comparison_notes = _conditional_comparisons(data, target)
    return EdaFeaturesResponse(season=season, snapshot_date=snapshot_date, n_matches=len(data),
        common_n=int(common_mask.sum()), groups=_feature_groups(records), features=records,
        total_candidates=metadata["total_candidates"], excluded_candidates=metadata["excluded_candidates"],
        catalogue=catalogue, catalogue_groups=_feature_groups(catalogue),
        correlation_features=correlation_features, correlation_matrix=matrix,
        elo_outcomes=elo_outcomes, conditional_comparisons=comparisons,
        notes=["Spearman mô tả liên hệ giữa chỉ số với hiệu số bàn thắng; tương quan không chứng minh quan hệ nhân quả.",
               "Mẫu riêng dùng n hợp lệ của từng biến; mẫu chung chỉ giữ trận đủ các biến đại diện, không yêu cầu đủ toàn bộ danh mục.",
               "Danh mục gồm toàn bộ ứng viên bóng đá trong metadata EDA; đã loại nhóm thị trường và không bổ sung biến mạng lưới gr_. Biến chưa có trong snapshot có độ phủ 0 và được đánh dấu không sẵn có.",
               "Ma trận 8 biến có hai mẫu: từng cặp dùng mọi trận đủ cả hai biến; mẫu chung dùng cùng tập trận của các biến đại diện. n được trả riêng ở từng ô.",
               "Elo là thước đo sức mạnh tự tính từ kết quả EPL trước trận, không phải sức mạnh quan sát trực tiếp; các dải Elo cố định dùng chênh lệch chủ nhà trừ đội khách.",
               "So sánh thấp/cao dùng các trận đồng thời đủ Elo, chỉ số được xét và tỷ số. Ngưỡng phân vị 1/3 và 2/3 được tính một lần trong phạm vi đã chọn: thấp ≤ ngưỡng 1/3, cao ≥ ngưỡng 2/3; giữ nguyên khi giới hạn |chênh Elo| ≤ 50.",
               "Giới hạn hai đội gần Elo chỉ thêm bối cảnh mô tả; khác biệt còn lại không xác nhận tác động nhân quả. Mỗi nhóm có n và Elo trung bình riêng; nhóm không có trận trả tỷ lệ trống.",
               "Chuỗi phong độ là biến phi số: có đo độ phủ nhưng không tính Spearman hoặc mã hóa thứ tự W/D/L tùy ý.",
               "Độ phủ nhóm là trung bình tỷ lệ có dữ liệu của các biến trong nhóm, không phải tỷ lệ trận đủ cả nhóm.",
               "Điểm5, bàn ghi/thua5 và xG5 là trung bình trên tối đa 5 trận EPL có số liệu, không phải tổng 5 trận; số trận thắng/hòa/thua là số đếm. Số quan sát hợp lệ có thể khác nhau giữa chỉ số.",
               "Lịch sử phong độ có thể đi qua mùa và đã cũ khi đội trở lại EPL; không mặc nhiên tương đương phong độ gần nhất trên mọi đấu trường.",
               "Các cột lịch sử được thiết kế từ thông tin trước trận; thống kê cùng trận chỉ là nhãn mô tả trong EDA, không gán ngược thành thông tin đã biết trước giờ bóng lăn. Thời điểm công bố nguồn chưa được xác nhận ở đây.",
               "Khoảng cách EPL không phải thời gian nghỉ trên mọi đấu trường; hiệu số bàn thua/thứ hạng có chiều diễn giải ngược.",
               *comparison_notes])
