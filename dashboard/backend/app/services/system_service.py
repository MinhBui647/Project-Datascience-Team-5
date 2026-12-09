"""Service layer for the 6-module Training_ML_Hethong endpoints (/api/v1/system/*)."""
from __future__ import annotations

from datetime import datetime
import logging
from pathlib import Path
import re
from typing import Any, Literal
from zoneinfo import ZoneInfo

import pandas as pd

from ..core.config import READINESS_DIR, SYSTEM_MODELS_DIR, SYSTEM_OUTPUTS_DIR
from ..core.store import clean_float, clean_int, get_club_meta, get_store
from ..schemas.system import (
    CalibrationBinItem,
    ClubMatchPrep,
    FormationOvrItem,
    KeyFactorItem,
    LineupPlayerItem,
    RankProbCell,
    ScheduleOpponentItem,
    ScheduleRow,
    SeasonSimRow,
    StrengthRow,
    StyleMetricItem,
    StyleProfileRow,
    SystemClubIntelResponse,
    SystemMatchPrepResponse,
    SystemPairPredictionRow,
    SystemPredictionRow,
    SystemPredictionsResponse,
    SystemSeasonSimResponse,
    SystemTrackRecordResponse,
    TacticsRecommendationItem,
    TopScoreItem,
    TrackRecordItem,
)
from .readiness_service import _cached_by_signature, _clean_str, _read_csv_safe, _read_json_safe

logger = logging.getLogger(__name__)

_STYLE_METRICS: list[tuple[str, str]] = [
    ("possession", "Kiểm soát bóng"),
    ("passes", "Số đường chuyền"),
    ("pass_accuracy", "Độ chính xác chuyền"),
    ("shots", "Tổng số cú sút"),
    ("shots_inside_box", "Sút trong vòng cấm"),
    ("shots_outside_box", "Sút ngoài vòng cấm"),
    ("big_chances", "Cơ hội lớn"),
    ("tackles", "Tắc bóng"),
    ("interceptions", "Cắt bóng"),
    ("clearances", "Phá bóng"),
    ("duels_won", "Tranh chấp thắng"),
    ("fouls", "Phạm lỗi"),
    ("yellow_cards", "Thẻ vàng"),
]

_TOP_SCORE_RE = re.compile(r"^(\d+-\d+)\s*\(([0-9]+(?:\.[0-9]+)?)%\)$")
_IMPACT_PCT_RE = re.compile(r"([+-]?\d+(?:\.\d+)?)\s*%")
_FAVOR_TEAM_RE = re.compile(r"\bcho\s+(.+)$", re.IGNORECASE)
_OPPONENT_RE = re.compile(r"^(.+?)\s*\(([^)]+)\)\s*$")
_FORMATION_OVR_RE = re.compile(r"^(\S+)\s+([0-9]+(?:\.[0-9]+)?)$")


def _parse_bool(val: Any, default: bool = False) -> bool:
    if val is None or (isinstance(val, float) and pd.isna(val)) or pd.isna(val):
        return default
    if isinstance(val, bool):
        return val
    s = str(val).strip().lower()
    if s in {"true", "1", "yes", "y"}:
        return True
    if s in {"false", "0", "no", "n", ""}:
        return False
    return default


def _split_tokens(val: Any, sep: str) -> list[str]:
    s = _clean_str(val)
    if not s:
        return []
    return [part.strip() for part in s.split(sep) if part.strip()]


def _parse_top_scores(val: Any) -> list[TopScoreItem]:
    items: list[TopScoreItem] = []
    for part in _split_tokens(val, ";"):
        m = _TOP_SCORE_RE.match(part)
        if m:
            pct = clean_float(m.group(2))
            if pct is not None:
                items.append(TopScoreItem(score=m.group(1), probability_pct=pct))
    return items


def _parse_key_factors(val: Any) -> list[KeyFactorItem]:
    items: list[KeyFactorItem] = []
    for part in _split_tokens(val, ";"):
        if ":" in part:
            label_raw, detail = part.split(":", 1)
            label = label_raw.strip()
        else:
            label = part
            detail = part
        m_pct = _IMPACT_PCT_RE.search(detail)
        impact_pct = clean_float(m_pct.group(1)) if m_pct else None
        m_favor = _FAVOR_TEAM_RE.search(detail)
        favor_team = m_favor.group(1).strip() if m_favor else None
        items.append(
            KeyFactorItem(
                label=label,
                impact_pct=impact_pct,
                favor_team=favor_team,
                text=part,
            )
        )
    return items


def _parse_ovr_by_formation(val: Any) -> list[FormationOvrItem]:
    items: list[FormationOvrItem] = []
    for part in _split_tokens(val, ","):
        m = _FORMATION_OVR_RE.match(part)
        if m:
            ovr = clean_float(m.group(2))
            if ovr is not None:
                items.append(FormationOvrItem(formation=m.group(1), ovr=ovr))
    return items


def _parse_schedule_opponents(val: Any) -> list[ScheduleOpponentItem]:
    items: list[ScheduleOpponentItem] = []
    for part in _split_tokens(val, ","):
        m = _OPPONENT_RE.match(part)
        if m:
            opp = m.group(1).strip()
            tag = m.group(2).strip().lower()
            venue: Literal["home", "away", "unknown"]
            if tag == "nhà":
                venue = "home"
            elif tag == "khách":
                venue = "away"
            else:
                venue = "unknown"
            items.append(ScheduleOpponentItem(opponent=opp, venue=venue))
        else:
            items.append(ScheduleOpponentItem(opponent=part, venue="unknown"))
    return items


def _parse_usable_axes(val: Any) -> list[int]:
    if val is None or (isinstance(val, float) and pd.isna(val)) or pd.isna(val):
        return []
    if isinstance(val, (int, float)):
        v = clean_int(val)
        return [v] if v is not None else []
    s = str(val).strip().strip("[]")
    out: list[int] = []
    for tok in re.split(r"[,;\s]+", s):
        if tok:
            iv = clean_int(tok)
            if iv is not None:
                out.append(iv)
    return out


def _first_meta(df: pd.DataFrame) -> tuple[str | None, str | None, str | None]:
    if df.empty:
        return None, None, None
    row = df.iloc[0]
    verdict = _clean_str(row.get("readiness_verdict")) or None
    generated_at = _clean_str(row.get("generated_at")) or None
    features_sha256 = _clean_str(row.get("features_sha256")) or None
    return verdict, generated_at, features_sha256


def _team_aliases(query: str) -> set[str]:
    q = query.strip()
    aliases = {q.lower()}
    meta = get_club_meta(q)
    # A fallback display abbreviation is not a registered team alias.
    for k in ("club_id", "name"):
        v = meta.get(k)
        if v:
            aliases.add(str(v).strip().lower())
    return {a for a in aliases if a}


def _match_team_mask(df: pd.DataFrame, team_col: str, club_col: str | None, query: str) -> pd.Series:
    aliases = _team_aliases(query)
    mask = pd.Series(False, index=df.index)
    if team_col in df.columns:
        mask = df[team_col].astype(str).str.strip().str.lower().isin(aliases)
    if club_col and club_col in df.columns:
        mask = mask | df[club_col].astype(str).str.strip().str.lower().isin(aliases)
    return mask


def _sanitize_summary_dict(obj: Any) -> Any:
    if isinstance(obj, dict):
        out: dict[str, Any] = {}
        for k, v in obj.items():
            key_str = str(k)
            if "bookmaker" in key_str.lower():
                key_str = key_str.replace("bookmaker", "external_reference").replace(
                    "Bookmaker", "ExternalReference"
                )
            out[key_str] = _sanitize_summary_dict(v)
        return out
    if isinstance(obj, list):
        return [_sanitize_summary_dict(item) for item in obj]
    if isinstance(obj, bool):
        return obj
    if isinstance(obj, int):
        return obj
    if isinstance(obj, float):
        return clean_float(obj)
    return obj


def _load_predictions_bundle() -> tuple[
    pd.DataFrame, pd.DataFrame, list[str], str | None, str | None, str | None, str | None
]:
    pred_path = SYSTEM_OUTPUTS_DIR / "predictions.csv"
    pair_path = SYSTEM_OUTPUTS_DIR / "pair_predictions.csv"
    report_path = READINESS_DIR / "readiness_report.json"

    def _compute() -> tuple[
        pd.DataFrame, pd.DataFrame, list[str], str | None, str | None, str | None, str | None
    ]:
        pred_df = _read_csv_safe(pred_path)
        pair_df = _read_csv_safe(pair_path)
        report = _read_json_safe(report_path)

        verdict, generated_at, sha = _first_meta(pred_df)
        if not verdict:
            v2, g2, s2 = _first_meta(pair_df)
            verdict = verdict or v2
            generated_at = generated_at or g2
            sha = sha or s2

        data_as_of: str | None = None
        if not pair_df.empty and "data_as_of" in pair_df.columns:
            vals = pair_df["data_as_of"].dropna().astype(str).str.strip()
            if not vals.empty:
                data_as_of = str(vals.iloc[0])
        if not data_as_of:
            data_as_of = _clean_str(report.get("inputs", {}).get("latest_played_match")) or None

        team_set: set[str] = set()
        src_df = pair_df if not pair_df.empty else pred_df
        for col in ("home_team", "away_team"):
            if col in src_df.columns:
                team_set.update(
                    str(x).strip() for x in src_df[col].dropna().tolist() if str(x).strip()
                )
        teams = sorted(team_set)
        return pred_df, pair_df, teams, verdict, generated_at, data_as_of, sha

    return _cached_by_signature("system_predictions_bundle", [pred_path, pair_path, report_path], _compute)


_LONDON_TZ = ZoneInfo("Europe/London")


def _get_live_played_state() -> tuple[set[str], str | None]:
    """Return (played_match_ids, latest_played_date) from live DataStore; safe fallback if unavailable."""
    try:
        store = get_store()
    except Exception as exc:  # noqa: BLE001
        logger.debug("system_service: cannot load DataStore for played filter: %s", exc)
        return set(), None
    if store.matches.empty:
        return set(), None
    played_ids = (
        set(store.matches["match_id"].astype(str).str.strip())
        if "match_id" in store.matches.columns
        else set()
    )
    latest_date: str | None = None
    if "date" in store.matches.columns:
        raw_max = store.matches["date"].dropna().astype(str).max()
        if raw_max and len(raw_max) >= 10:
            latest_date = raw_max[:10]
    return played_ids, latest_date


def get_system_predictions(
    home: str | None = None,
    away: str | None = None,
) -> SystemPredictionsResponse:
    pred_path = SYSTEM_OUTPUTS_DIR / "predictions.csv"
    pair_path = SYSTEM_OUTPUTS_DIR / "pair_predictions.csv"
    if not pred_path.exists() and not pair_path.exists():
        return SystemPredictionsResponse(available=False)

    pred_df, pair_df, teams, verdict, generated_at, data_as_of, sha = _load_predictions_bundle()
    played_ids, latest_played_date = _get_live_played_state()
    cutoff_candidates = [
        d
        for d in (
            generated_at[:10] if generated_at and len(generated_at) >= 10 else None,
            latest_played_date,
            datetime.now(_LONDON_TZ).strftime("%Y-%m-%d"),
        )
        if d
    ]
    ref_date_cutoff = max(cutoff_candidates) if cutoff_candidates else None

    upcoming: list[SystemPredictionRow] = []
    if not pred_df.empty:
        for row in pred_df.to_dict(orient="records"):
            match_id = _clean_str(row.get("match_id"))
            if match_id and match_id in played_ids:
                continue
            date_str = _clean_str(row.get("date"))
            is_overdue = bool(date_str and ref_date_cutoff and date_str < ref_date_cutoff)
            upcoming.append(
                SystemPredictionRow(
                    match_id=match_id,
                    season=_clean_str(row.get("season")),
                    date=date_str,
                    kickoff_time=_clean_str(row.get("kickoff_time")) or None,
                    home_team=_clean_str(row.get("home_team")),
                    away_team=_clean_str(row.get("away_team")),
                    conclusion=_clean_str(row.get("conclusion")),
                    conclusion_level=_clean_str(row.get("conclusion_level")) or None,
                    confidence=clean_float(row.get("confidence")) or 0.0,
                    p_home=clean_float(row.get("p_home")) or 0.0,
                    p_draw=clean_float(row.get("p_draw")) or 0.0,
                    p_away=clean_float(row.get("p_away")) or 0.0,
                    pred_result=_clean_str(row.get("pred_result")),
                    pred_home_goals=clean_int(row.get("pred_home_goals")) or 0,
                    pred_away_goals=clean_int(row.get("pred_away_goals")) or 0,
                    likeliest_score=_clean_str(row.get("likeliest_score")),
                    top_scores=_parse_top_scores(row.get("top_scores")),
                    exp_home_goals=clean_float(row.get("exp_home_goals")) or 0.0,
                    exp_away_goals=clean_float(row.get("exp_away_goals")) or 0.0,
                    hist_fav_win_rate=clean_float(row.get("hist_fav_win_rate")),
                    hist_fav_not_lose_rate=clean_float(row.get("hist_fav_not_lose_rate")),
                    hist_n=clean_int(row.get("hist_n")) or 0,
                    key_factors=_parse_key_factors(row.get("key_factors")),
                    model_variant=_clean_str(row.get("model_variant"), "main"),
                    data_quality_flag=_clean_str(row.get("data_quality_flag"), "ok"),
                    flag_detail=_clean_str(row.get("flag_detail")) or None,
                    is_overdue=is_overdue,
                )
            )

    pair_item: SystemPairPredictionRow | None = None
    if home and away and not pair_df.empty:
        mask = _match_team_mask(pair_df, "home_team", "home_club_id", home) & _match_team_mask(
            pair_df, "away_team", "away_club_id", away
        )
        matched = pair_df[mask]
        if not matched.empty:
            row = matched.iloc[0].to_dict()
            raw_sched_mid = _clean_str(row.get("scheduled_match_id")) or None
            if raw_sched_mid and raw_sched_mid in played_ids:
                raw_sched_mid = None
            pair_item = SystemPairPredictionRow(
                scheduled_match_id=raw_sched_mid,
                home_club_id=_clean_str(row.get("home_club_id")),
                away_club_id=_clean_str(row.get("away_club_id")),
                home_team=_clean_str(row.get("home_team")),
                away_team=_clean_str(row.get("away_team")),
                conclusion=_clean_str(row.get("conclusion")),
                conclusion_level=_clean_str(row.get("conclusion_level")) or None,
                confidence=clean_float(row.get("confidence")) or 0.0,
                p_home=clean_float(row.get("p_home")) or 0.0,
                p_draw=clean_float(row.get("p_draw")) or 0.0,
                p_away=clean_float(row.get("p_away")) or 0.0,
                pred_result=_clean_str(row.get("pred_result")),
                pred_home_goals=clean_int(row.get("pred_home_goals")) or 0,
                pred_away_goals=clean_int(row.get("pred_away_goals")) or 0,
                likeliest_score=_clean_str(row.get("likeliest_score")),
                top_scores=_parse_top_scores(row.get("top_scores")),
                exp_home_goals=clean_float(row.get("exp_home_goals")) or 0.0,
                exp_away_goals=clean_float(row.get("exp_away_goals")) or 0.0,
                hist_fav_win_rate=clean_float(row.get("hist_fav_win_rate")),
                hist_fav_not_lose_rate=clean_float(row.get("hist_fav_not_lose_rate")),
                hist_n=clean_int(row.get("hist_n")) or 0,
                key_factors=_parse_key_factors(row.get("key_factors")),
                model_variant=_clean_str(row.get("model_variant"), "main"),
                data_quality_flag=_clean_str(row.get("data_quality_flag"), "ok"),
                flag_detail=_clean_str(row.get("flag_detail")) or None,
                home_elo=clean_float(row.get("home_elo")),
                away_elo=clean_float(row.get("away_elo")),
                home_position=clean_int(row.get("home_position")),
                away_position=clean_int(row.get("away_position")),
                home_form=_clean_str(row.get("home_form")) or None,
                away_form=_clean_str(row.get("away_form")) or None,
                h2h_matches=clean_int(row.get("h2h_matches")) or 0,
                h2h_home_points=clean_float(row.get("h2h_home_points")),
                data_as_of=_clean_str(row.get("data_as_of")) or None,
                reference_date=_clean_str(row.get("reference_date")) or None,
            )

    return SystemPredictionsResponse(
        available=True,
        readiness_verdict=verdict,
        generated_at=generated_at,
        data_as_of=data_as_of,
        features_sha256=sha,
        teams=teams,
        upcoming=upcoming,
        pair=pair_item,
    )


def _build_tactics_item(row: dict[str, Any]) -> TacticsRecommendationItem:
    return TacticsRecommendationItem(
        club_id=_clean_str(row.get("club_id")),
        team=_clean_str(row.get("team")),
        opponent=_clean_str(row.get("opponent")),
        home=_parse_bool(row.get("home")),
        elo_gap=clean_float(row.get("elo_gap")),
        opponent_class=_clean_str(row.get("opponent_class")),
        recommended_stance=_clean_str(row.get("recommended_stance")),
        stance_basis=_clean_str(row.get("stance_basis")),
        usual_formation=_clean_str(row.get("usual_formation")),
        recommended_formation=_clean_str(row.get("recommended_formation")),
        formation_changed=_parse_bool(row.get("formation_changed")),
        change_reason=_clean_str(row.get("change_reason")),
        team_ovr_full_squad=clean_float(row.get("team_ovr_full_squad")),
        team_ovr_usual_now=clean_float(row.get("team_ovr_usual_now")),
        team_ovr_recommended=clean_float(row.get("team_ovr_recommended")),
        absent=_split_tokens(row.get("absent"), ";"),
        replaced=_split_tokens(row.get("replaced"), ";"),
        replacements=_split_tokens(row.get("replacements"), ";"),
        recommended_xi=_split_tokens(row.get("recommended_xi"), ","),
        ovr_by_formation=_parse_ovr_by_formation(row.get("ovr_by_formation")),
        explanations=_split_tokens(row.get("explanation"), "|"),
        match_id=_clean_str(row.get("match_id")) or None,
        date=_clean_str(row.get("date")) or None,
    )


def _build_club_match_prep(
    team_query: str,
    match_id: str | None,
    lineup_df: pd.DataFrame,
    tactics_df: pd.DataFrame,
    strict_match_id: bool = False,
) -> ClubMatchPrep | None:
    sub_lineup = pd.DataFrame()
    if not lineup_df.empty:
        mask = _match_team_mask(lineup_df, "team", "club_id", team_query)
        if match_id and "match_id" in lineup_df.columns:
            m_mask = mask & lineup_df["match_id"].astype(str).str.strip().eq(match_id.strip())
            sub_lineup = lineup_df[m_mask]
            if sub_lineup.empty and not strict_match_id:
                sub_lineup = lineup_df[mask]
        elif not strict_match_id:
            sub_lineup = lineup_df[mask]

    sub_tactics = pd.DataFrame()
    if not tactics_df.empty:
        mask = _match_team_mask(tactics_df, "team", "club_id", team_query)
        if match_id and "match_id" in tactics_df.columns:
            m_mask = mask & tactics_df["match_id"].astype(str).str.strip().eq(match_id.strip())
            sub_tactics = tactics_df[m_mask]
            if sub_tactics.empty and not strict_match_id:
                sub_tactics = tactics_df[mask]
        elif not strict_match_id:
            sub_tactics = tactics_df[mask]

    if not match_id and not strict_match_id and not sub_lineup.empty and "match_id" in sub_lineup.columns:
        chosen_mid = None
        if not sub_tactics.empty and "match_id" in sub_tactics.columns:
            chosen_mid = _clean_str(sub_tactics.iloc[0].get("match_id")) or None
        if not chosen_mid:
            chosen_mid = _clean_str(sub_lineup.iloc[0].get("match_id")) or None
        if chosen_mid:
            sub_lineup = sub_lineup[sub_lineup["match_id"].astype(str).str.strip().eq(chosen_mid)]
            if not sub_tactics.empty and "match_id" in sub_tactics.columns:
                sub_tactics = sub_tactics[sub_tactics["match_id"].astype(str).str.strip().eq(chosen_mid)]

    if sub_lineup.empty and sub_tactics.empty:
        return None

    tactics_item = (
        _build_tactics_item(sub_tactics.iloc[0].to_dict()) if not sub_tactics.empty else None
    )

    club_id = ""
    team_name = team_query
    resolved_match_id = match_id
    date_str: str | None = None
    opponent: str | None = None

    if not sub_lineup.empty:
        first = sub_lineup.iloc[0]
        club_id = _clean_str(first.get("club_id"))
        team_name = _clean_str(first.get("team"), team_query)
        resolved_match_id = _clean_str(first.get("match_id")) or resolved_match_id
        date_str = _clean_str(first.get("date")) or None
        opponent = _clean_str(first.get("opp")) or None
    if tactics_item is not None:
        club_id = club_id or tactics_item.club_id
        team_name = tactics_item.team or team_name
        resolved_match_id = tactics_item.match_id or resolved_match_id
        date_str = date_str or tactics_item.date
        opponent = opponent or tactics_item.opponent

    available_players: list[LineupPlayerItem] = []
    absent_players: list[LineupPlayerItem] = []

    if not sub_lineup.empty:
        work = sub_lineup.copy()
        work["_rank"] = pd.to_numeric(work.get("rank_in_club", pd.Series(index=work.index, dtype=float)), errors="coerce").fillna(999)
        work["_pstart"] = pd.to_numeric(work.get("p_start", pd.Series(index=work.index, dtype=float)), errors="coerce").fillna(0.0)
        work = work.sort_values(["_rank", "_pstart"], ascending=[True, False])

        for row in work.to_dict(orient="records"):
            status = _clean_str(row.get("status"))
            availability = _clean_str(row.get("availability"), "ok")
            p_start = clean_float(row.get("p_start")) or 0.0
            player = LineupPlayerItem(
                element=clean_int(row.get("element")) or 0,
                name=_clean_str(row.get("name")),
                position=_clean_str(row.get("position")),
                p_start=p_start,
                rank_in_club=clean_int(row.get("rank_in_club")) or 0,
                status=status,
                availability=availability,
                start_rate5=clean_float(row.get("start_rate5")),
                days_since_played=clean_float(row.get("days_since_played")),
            )
            is_absent = status.lower().startswith("vắng mặt") or (
                availability.lower() != "ok" and p_start == 0.0
            )
            if is_absent:
                absent_players.append(player)
            else:
                available_players.append(player)

    starting_xi = available_players[:11]
    bench = available_players[11:]

    return ClubMatchPrep(
        club_id=club_id,
        team=team_name,
        match_id=resolved_match_id,
        date=date_str,
        opponent=opponent,
        starting_xi=starting_xi,
        bench=bench,
        absent_players=absent_players,
        tactics=tactics_item,
    )


def get_system_match_prep(
    home: str | None = None,
    away: str | None = None,
    match_id: str | None = None,
) -> SystemMatchPrepResponse:
    lineup_path = SYSTEM_OUTPUTS_DIR / "lineup_predictions.csv"
    tactics_path = SYSTEM_OUTPUTS_DIR / "tactics_recommendations.csv"
    pred_path = SYSTEM_OUTPUTS_DIR / "predictions.csv"

    if not lineup_path.exists() and not tactics_path.exists():
        return SystemMatchPrepResponse(available=False)

    def _load_bundle() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, str | None, str | None]:
        ldf = _read_csv_safe(lineup_path)
        tdf = _read_csv_safe(tactics_path)
        pdf = _read_csv_safe(pred_path)
        v, g, _ = _first_meta(ldf if not ldf.empty else tdf)
        return ldf, tdf, pdf, v, g

    lineup_df, tactics_df, pred_df, verdict, generated_at = _cached_by_signature(
        "system_match_prep_bundle", [lineup_path, tactics_path, pred_path], _load_bundle
    )

    home_q = home.strip() if home and home.strip() else None
    away_q = away.strip() if away and away.strip() else None
    mid_q = match_id.strip() if match_id and match_id.strip() else None

    if mid_q and (home_q is None or away_q is None):
        if not pred_df.empty and "match_id" in pred_df.columns:
            m_rows = pred_df[pred_df["match_id"].astype(str).str.strip().eq(mid_q)]
            if not m_rows.empty:
                home_q = home_q or _clean_str(m_rows.iloc[0].get("home_team")) or None
                away_q = away_q or _clean_str(m_rows.iloc[0].get("away_team")) or None
        if (home_q is None or away_q is None) and not tactics_df.empty and "match_id" in tactics_df.columns:
            t_rows = tactics_df[tactics_df["match_id"].astype(str).str.strip().eq(mid_q)]
            for tr in t_rows.to_dict(orient="records"):
                if _parse_bool(tr.get("home")):
                    home_q = home_q or _clean_str(tr.get("team")) or None
                else:
                    away_q = away_q or _clean_str(tr.get("team")) or None

    played_ids: set[str] = set()
    if mid_q is None:
        played_ids, _ = _get_live_played_state()

    def _unplayed_mask(df: pd.DataFrame) -> pd.Series:
        if not played_ids or "match_id" not in df.columns:
            return pd.Series(True, index=df.index)
        return ~df["match_id"].astype(str).str.strip().isin(played_ids)

    if mid_q is None and home_q is None and away_q is None:
        if not pred_df.empty:
            unplayed_pred = pred_df[_unplayed_mask(pred_df)]
            source_pred = unplayed_pred if not unplayed_pred.empty else pred_df
            mid_q = _clean_str(source_pred.iloc[0].get("match_id")) or None
            home_q = _clean_str(source_pred.iloc[0].get("home_team")) or None
            away_q = _clean_str(source_pred.iloc[0].get("away_team")) or None
        elif not tactics_df.empty:
            home_rows = tactics_df[tactics_df["home"].apply(lambda v: _parse_bool(v)) & _unplayed_mask(tactics_df)]
            if home_rows.empty:
                home_rows = tactics_df[tactics_df["home"].apply(lambda v: _parse_bool(v))]
            if not home_rows.empty:
                r0 = home_rows.iloc[0]
                home_q = _clean_str(r0.get("team")) or None
                away_q = _clean_str(r0.get("opponent")) or None
                mid_q = _clean_str(r0.get("match_id")) or None

    strict_pair = False
    if mid_q is None and home_q is not None and away_q is not None:
        strict_pair = True
        if not pred_df.empty and {"match_id", "home_team", "away_team"}.issubset(pred_df.columns):
            pm = (
                _match_team_mask(pred_df, "home_team", "home_club_id", home_q)
                & _match_team_mask(pred_df, "away_team", "away_club_id", away_q)
                & _unplayed_mask(pred_df)
            )
            if pm.any():
                mid_q = _clean_str(pred_df.loc[pm].iloc[0].get("match_id")) or None
        if mid_q is None and not tactics_df.empty and {"match_id", "team", "opponent"}.issubset(tactics_df.columns):
            tm = (
                _match_team_mask(tactics_df, "team", "club_id", home_q)
                & _match_team_mask(tactics_df, "opponent", None, away_q)
                & _unplayed_mask(tactics_df)
            )
            if "home" in tactics_df.columns:
                tm = tm & tactics_df["home"].apply(lambda v: _parse_bool(v))
            if tm.any():
                mid_q = _clean_str(tactics_df.loc[tm].iloc[0].get("match_id")) or None
        if mid_q is None and not lineup_df.empty and {"match_id", "team", "opp"}.issubset(lineup_df.columns):
            lm = (
                _match_team_mask(lineup_df, "team", "club_id", home_q)
                & _match_team_mask(lineup_df, "opp", None, away_q)
                & _unplayed_mask(lineup_df)
            )
            if "home" in lineup_df.columns:
                lm &= lineup_df["home"].apply(_parse_bool)
            else:
                home_codes = lineup_df["match_id"].astype(str).str.extract(
                    r"^EPL_\d{4}_\d{4}_([^_]+)_[^_]+$", expand=False
                )
                # Match IDs encode the official home club when no side column
                # exists. Unknown ID formats cannot prove the orientation.
                lm &= home_codes.str.casefold().isin(_team_aliases(home_q))
            if lm.any():
                mid_q = _clean_str(lineup_df.loc[lm].iloc[0].get("match_id")) or None

    strict_match = bool(mid_q is not None or strict_pair)
    home_prep = (
        _build_club_match_prep(home_q, mid_q, lineup_df, tactics_df, strict_match_id=strict_match)
        if home_q
        else None
    )
    away_prep = (
        _build_club_match_prep(away_q, mid_q, lineup_df, tactics_df, strict_match_id=strict_match)
        if away_q
        else None
    )

    return SystemMatchPrepResponse(
        available=True,
        readiness_verdict=verdict,
        generated_at=generated_at,
        home=home_prep,
        away=away_prep,
    )


def get_system_season_simulation() -> SystemSeasonSimResponse:
    sim_path = SYSTEM_OUTPUTS_DIR / "season_simulation.csv"
    probs_path = SYSTEM_OUTPUTS_DIR / "season_rank_probs.csv"
    if not sim_path.exists():
        return SystemSeasonSimResponse(available=False)

    def _compute() -> SystemSeasonSimResponse:
        sim_df = _read_csv_safe(sim_path)
        probs_df = _read_csv_safe(probs_path)
        if sim_df.empty:
            return SystemSeasonSimResponse(available=False)

        verdict, generated_at, _ = _first_meta(sim_df)
        first = sim_df.iloc[0]
        data_as_of = _clean_str(first.get("data_as_of")) or None
        n_sims = clean_int(first.get("n_sims")) or 0
        sigma = clean_float(first.get("sigma"))

        rows: list[SeasonSimRow] = []
        for row in sim_df.to_dict(orient="records"):
            rows.append(
                SeasonSimRow(
                    team=_clean_str(row.get("team")),
                    club_id=_clean_str(row.get("club_id")),
                    played=clean_int(row.get("played")) or 0,
                    points=clean_int(row.get("points")) or 0,
                    goal_diff=clean_int(row.get("goal_diff")) or 0,
                    remaining_matches=clean_int(row.get("remaining_matches")) or 0,
                    exp_points=clean_float(row.get("exp_points")) or 0.0,
                    points_p10=clean_float(row.get("points_p10")) or 0.0,
                    points_p90=clean_float(row.get("points_p90")) or 0.0,
                    exp_rank=clean_float(row.get("exp_rank")) or 0.0,
                    most_likely_rank=clean_int(row.get("most_likely_rank")) or 0,
                    p_most_likely_rank=clean_float(row.get("p_most_likely_rank")) or 0.0,
                    p_title=clean_float(row.get("p_title")) or 0.0,
                    p_top4=clean_float(row.get("p_top4")) or 0.0,
                    p_relegation=clean_float(row.get("p_relegation")) or 0.0,
                    fixtures_fallback_model=clean_int(row.get("fixtures_fallback_model")) or 0,
                )
            )

        rank_probs: list[RankProbCell] = []
        if not probs_df.empty:
            for row in probs_df.to_dict(orient="records"):
                rank_probs.append(
                    RankProbCell(
                        team=_clean_str(row.get("team")),
                        club_id=_clean_str(row.get("club_id")),
                        rank=clean_int(row.get("rank")) or 0,
                        probability=clean_float(row.get("probability")) or 0.0,
                    )
                )

        return SystemSeasonSimResponse(
            available=True,
            readiness_verdict=verdict,
            generated_at=generated_at,
            data_as_of=data_as_of,
            n_sims=n_sims,
            sigma=sigma,
            rows=rows,
            rank_probs=rank_probs,
        )

    return _cached_by_signature("system_season_sim", [sim_path, probs_path], _compute)


def get_system_club_intel() -> SystemClubIntelResponse:
    str_path = SYSTEM_OUTPUTS_DIR / "strength_current.csv"
    sch_path = SYSTEM_OUTPUTS_DIR / "schedule_difficulty.csv"
    sty_path = SYSTEM_OUTPUTS_DIR / "style_profiles.csv"
    report_path = READINESS_DIR / "readiness_report.json"

    if not str_path.exists() and not sch_path.exists() and not sty_path.exists():
        return SystemClubIntelResponse(available=False)

    def _compute() -> SystemClubIntelResponse:
        str_df = _read_csv_safe(str_path)
        sch_df = _read_csv_safe(sch_path)
        sty_df = _read_csv_safe(sty_path)
        report = _read_json_safe(report_path)

        verdict, generated_at, _ = _first_meta(
            str_df if not str_df.empty else (sch_df if not sch_df.empty else sty_df)
        )

        modules = report.get("modules", {})
        str_reasons = [str(x) for x in modules.get("strength", {}).get("reasons", [])]
        sty_reasons = [str(x) for x in modules.get("style", {}).get("reasons", [])]
        strength_condition = "; ".join(str_reasons) if str_reasons else None
        style_condition = "; ".join(sty_reasons) if sty_reasons else None

        strength_rows: list[StrengthRow] = []
        if not str_df.empty:
            for row in str_df.to_dict(orient="records"):
                table_rank = clean_int(row.get("table_rank")) or 0
                true_rank = clean_int(row.get("true_strength_rank")) or 0
                raw_missing = _clean_str(row.get("missing_inputs"))
                missing_list = [
                    tok.strip()
                    for tok in re.split(r"[,;]+", raw_missing)
                    if tok.strip()
                ]
                strength_rows.append(
                    StrengthRow(
                        season=_clean_str(row.get("season")),
                        team=_clean_str(row.get("team")),
                        played=clean_int(row.get("played")) or 0,
                        points=clean_int(row.get("points")) or 0,
                        goal_diff=clean_int(row.get("goal_diff")) or 0,
                        table_rank=table_rank,
                        pred_rest_ppg=clean_float(row.get("pred_rest_ppg")),
                        true_strength_rank=true_rank,
                        rank_gap=table_rank - true_rank,
                        projected_points=clean_float(row.get("projected_points")),
                        projected_rank=clean_int(row.get("projected_rank")) or 0,
                        verdict=_clean_str(row.get("verdict")),
                        model_variant=_clean_str(row.get("model_variant"), "main"),
                        missing_inputs=missing_list,
                        elo=clean_float(row.get("elo")),
                        fm_xgd_pg=clean_float(row.get("fm_xgd_pg")),
                        sot_diff_pg=clean_float(row.get("sot_diff_pg")),
                        bc_diff_pg=clean_float(row.get("bc_diff_pg")),
                        gd_pg=clean_float(row.get("gd_pg")),
                        ppg=clean_float(row.get("ppg")),
                    )
                )

        schedule_rows: list[ScheduleRow] = []
        if not sch_df.empty:
            for row in sch_df.to_dict(orient="records"):
                schedule_rows.append(
                    ScheduleRow(
                        team=_clean_str(row.get("team")),
                        n_matches=clean_int(row.get("n_matches")) or 0,
                        n_home=clean_int(row.get("n_home")) or 0,
                        difficulty=clean_float(row.get("difficulty")),
                        own_elo=clean_float(row.get("own_elo")),
                        first_date=_clean_str(row.get("first_date")),
                        last_date=_clean_str(row.get("last_date")),
                        opponents=_parse_schedule_opponents(row.get("opponents")),
                        hardest_opponent=_clean_str(row.get("hardest_opponent")),
                        difficulty_rank=clean_int(row.get("difficulty_rank")) or 0,
                        expected_points=clean_float(row.get("expected_points")),
                        complete_window=_parse_bool(row.get("complete_window")),
                        verdict=_clean_str(row.get("verdict")),
                    )
                )

        style_rows: list[StyleProfileRow] = []
        if not sty_df.empty:
            for row in sty_df.to_dict(orient="records"):
                usable_axes = _parse_usable_axes(row.get("usable_axes"))
                # Hard constraint: only expose axis1 when axis 1 is usable; never expose axis2/axis3.
                axis1_val = clean_float(row.get("axis1")) if 1 in usable_axes else None
                metrics: list[StyleMetricItem] = []
                for key, label in _STYLE_METRICS:
                    z_val = clean_float(row.get(f"z_{key}"))
                    rank_val = clean_int(row.get(f"rank_{key}"))
                    metrics.append(
                        StyleMetricItem(
                            key=key,
                            label=label,
                            z_score=z_val if z_val is not None else 0.0,
                            rank=rank_val if rank_val is not None else 0,
                        )
                    )
                style_rows.append(
                    StyleProfileRow(
                        season=_clean_str(row.get("season")),
                        team=_clean_str(row.get("team")),
                        n_matches=clean_int(row.get("n_matches")) or 0,
                        axis1=axis1_val,
                        usable_axes=usable_axes,
                        similar_1=_clean_str(row.get("similar_1")) or None,
                        similar_2=_clean_str(row.get("similar_2")) or None,
                        similar_distance=clean_float(row.get("similar_distance")),
                        profile=_clean_str(row.get("profile")),
                        metrics=metrics,
                    )
                )

        return SystemClubIntelResponse(
            available=True,
            readiness_verdict=verdict,
            generated_at=generated_at,
            strength_condition=strength_condition,
            style_condition=style_condition,
            strength_rows=strength_rows,
            schedule_rows=schedule_rows,
            style_rows=style_rows,
        )

    return _cached_by_signature(
        "system_club_intel", [str_path, sch_path, sty_path, report_path], _compute
    )


def get_system_track_record() -> SystemTrackRecordResponse:
    tr_path = SYSTEM_OUTPUTS_DIR / "track_record.csv"
    cal_path = SYSTEM_MODELS_DIR / "evaluation" / "calibration_4a.csv"
    sum_path = SYSTEM_MODELS_DIR / "evaluation" / "summary.json"
    report_path = READINESS_DIR / "readiness_report.json"

    if not tr_path.exists() and not cal_path.exists() and not sum_path.exists():
        return SystemTrackRecordResponse(available=False)

    def _compute() -> SystemTrackRecordResponse:
        tr_df = _read_csv_safe(tr_path)
        cal_df = _read_csv_safe(cal_path)
        raw_summary = _read_json_safe(sum_path)
        report = _read_json_safe(report_path)

        verdict, generated_at, _ = _first_meta(tr_df)
        if not verdict:
            verdict = _clean_str(report.get("verdict")) or None
        if not generated_at:
            generated_at = _clean_str(report.get("created_at")) or None

        track_ev = report.get("modules", {}).get("track", {}).get("evidence", {})
        min_resolved = clean_int(track_ev.get("min_resolved")) or 30
        resolved: int | None = None
        if not tr_df.empty:
            resolved_rows = tr_df[
                tr_df["what"].astype(str).str.contains("trận đã có kết quả", case=False, na=False)
            ]
            target_row = resolved_rows.iloc[0] if not resolved_rows.empty else tr_df.iloc[0]
            resolved = clean_int(target_row.get("n"))
        if resolved is None:
            resolved = clean_int(track_ev.get("resolved"))
        resolved = resolved or 0

        rows: list[TrackRecordItem] = []
        if not tr_df.empty:
            for row in tr_df.to_dict(orient="records"):
                row_pub = _parse_bool(row.get("publish"), default=False)
                # Hard constraint: when publish is False, force value=None.
                row_val = clean_float(row.get("value")) if row_pub else None
                rows.append(
                    TrackRecordItem(
                        what=_clean_str(row.get("what")),
                        n=clean_int(row.get("n")) or 0,
                        value=row_val,
                        publish=row_pub,
                        note=_clean_str(row.get("note")),
                    )
                )

        publish = bool(resolved >= min_resolved and rows and any(r.publish for r in rows))

        calibration: list[CalibrationBinItem] = []
        if not cal_df.empty:
            for row in cal_df.to_dict(orient="records"):
                calibration.append(
                    CalibrationBinItem(
                        outcome=_clean_str(row.get("class")),
                        bin=_clean_str(row.get("bin")),
                        n=clean_int(row.get("n")) or 0,
                        mean_prob=clean_float(row.get("mean_prob")),
                        observed=clean_float(row.get("observed")),
                    )
                )

        eval_summary = _sanitize_summary_dict(raw_summary) if raw_summary else {}

        return SystemTrackRecordResponse(
            available=True,
            readiness_verdict=verdict,
            generated_at=generated_at,
            resolved=resolved,
            min_resolved=min_resolved,
            publish=publish,
            rows=rows,
            calibration=calibration,
            eval_summary=eval_summary,
        )

    return _cached_by_signature(
        "system_track_record", [tr_path, cal_path, sum_path, report_path], _compute
    )
