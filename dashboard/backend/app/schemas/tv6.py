"""Schemas for the TV6 pre-match analyst page (Phòng phân tích trước trận).

Every number in these responses is computed only from matches played strictly before the
match date (point-in-time), so the page can also be used to review a past match ("Kiểm chứng").
No betting odds or betting markets are used anywhere in this module.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class Tv6PanelStatus(BaseModel):
    available: bool
    reason: str | None = None
    source: str | None = None


class Tv6DataSources(BaseModel):
    matches_source: Literal["clean", "repo"]
    matches_file: str
    has_clean_matches: bool
    has_clean_availability: bool
    has_lineup_history: bool
    last_played_date: str | None = None
    notes: list[str] = Field(default_factory=list)


class Tv6Fixture(BaseModel):
    match_id: str
    date: str
    season: str | None = None
    home_team: str
    away_team: str
    status: Literal["upcoming", "played"]
    score: str | None = None


class Tv6FixturesResponse(BaseModel):
    upcoming: list[Tv6Fixture]
    recent_played: list[Tv6Fixture]
    teams: list[str]
    data_sources: Tv6DataSources


class Tv6MatchContext(BaseModel):
    mode: Literal["upcoming", "verify", "pair"]
    match_id: str | None = None
    date: str | None = None
    season: str | None = None
    home_team: str
    away_team: str
    cutoff_date: str
    score: str | None = None


# ---------- Bảng 1 · Phong độ thực chất ----------
class Tv6FormMatch(BaseModel):
    date: str
    opponent: str
    venue: Literal["H", "A"]
    gf: int
    ga: int
    xg: float | None = None
    xga: float | None = None
    result: Literal["W", "D", "L"]


class Tv6TeamForm(BaseModel):
    team: str
    matches: list[Tv6FormMatch]
    points: int
    goals_for: int
    goals_against: int
    n_xg: int
    xg_for: float | None = None
    xg_against: float | None = None
    finishing_delta: float | None = None
    defending_delta: float | None = None
    verdict: str


class Tv6FormPanel(BaseModel):
    status: Tv6PanelStatus
    window: int
    has_xg: bool
    xg_label: str | None = None
    home: Tv6TeamForm | None = None
    away: Tv6TeamForm | None = None


# ---------- Bảng 2 · Tạo và nhận cơ hội ----------
class Tv6ChanceMetric(BaseModel):
    key: str
    label: str
    home_for: float | None = None
    home_against: float | None = None
    away_for: float | None = None
    away_against: float | None = None
    league_avg: float | None = None
    home_for_pct: float | None = None
    home_against_pct: float | None = None
    away_for_pct: float | None = None
    away_against_pct: float | None = None


class Tv6ChancesPanel(BaseModel):
    status: Tv6PanelStatus
    window: int
    season: str | None = None
    n_teams: int = 0
    metrics: list[Tv6ChanceMetric] = Field(default_factory=list)
    insights: list[str] = Field(default_factory=list)


# ---------- Bảng 3 · Nhân sự vắng mặt ----------
class Tv6AbsentPlayer(BaseModel):
    name: str
    position: str | None = None
    reason: str
    status: Literal["Out", "Doubtful"]
    minutes_share5: float | None = None
    starts5: int | None = None
    minutes_share_season: float | None = None
    ws_rating: float | None = None


class Tv6TeamAbsence(BaseModel):
    team: str
    players: list[Tv6AbsentPlayer]
    n_out: int
    n_doubtful: int
    lost_minutes_share: float | None = None
    doubtful_minutes_share: float | None = None
    window_matches: int = 0


class Tv6AbsencePanel(BaseModel):
    status: Tv6PanelStatus
    home: Tv6TeamAbsence | None = None
    away: Tv6TeamAbsence | None = None


# ---------- Bảng 4 · Lịch và thể lực ----------
class Tv6RecentMatch(BaseModel):
    date: str
    opponent: str
    venue: Literal["H", "A"]
    result: Literal["W", "D", "L"]
    score: str


class Tv6TeamRest(BaseModel):
    team: str
    last_match_date: str | None = None
    rest_days: int | None = None
    matches_14d: int | None = None
    matches_21d: int | None = None
    recent: list[Tv6RecentMatch] = Field(default_factory=list)


class Tv6RestBucket(BaseModel):
    key: str
    label: str
    n: int
    home_win: float | None = None
    draw: float | None = None
    away_win: float | None = None
    home_ppg: float | None = None


class Tv6RestPanel(BaseModel):
    status: Tv6PanelStatus
    match_date: str | None = None
    home: Tv6TeamRest | None = None
    away: Tv6TeamRest | None = None
    rest_diff: int | None = None
    bucket_key: str | None = None
    buckets: list[Tv6RestBucket] = Field(default_factory=list)
    league_n: int = 0
    note: str | None = None


# ---------- Bảng 5 · Đối đầu chiến thuật ----------
class Tv6H2HMeeting(BaseModel):
    date: str
    season: str | None = None
    home_team: str
    away_team: str
    home_goals: int
    away_goals: int
    home_xg: float | None = None
    away_xg: float | None = None
    home_manager: str | None = None
    away_manager: str | None = None
    result: Literal["W", "D", "L"]


class Tv6FormationMatchup(BaseModel):
    home_shape: str
    away_shape: str
    n: int
    win: float | None = None
    draw: float | None = None
    loss: float | None = None
    ppg: float | None = None
    xg_for: float | None = None
    xg_against: float | None = None
    seasons: str | None = None


class Tv6H2HPanel(BaseModel):
    status: Tv6PanelStatus
    n: int = 0
    wins: int = 0
    draws: int = 0
    losses: int = 0
    goals_for: int = 0
    goals_against: int = 0
    meetings: list[Tv6H2HMeeting] = Field(default_factory=list)
    has_xg: bool = False
    home_manager: str | None = None
    away_manager: str | None = None
    manager_meetings: int | None = None
    manager_wins: int | None = None
    manager_draws: int | None = None
    manager_losses: int | None = None
    formation: Tv6FormationMatchup | None = None
    notes: list[str] = Field(default_factory=list)


# ---------- Bảng 6 · Kịch bản theo hiệp ----------
class Tv6HalftimeRow(BaseModel):
    state: Literal["lead", "level", "trail"]
    label: str
    n: int
    win: float | None = None
    draw: float | None = None
    loss: float | None = None
    league_win: float | None = None
    league_draw: float | None = None
    league_loss: float | None = None


class Tv6TeamHalftime(BaseModel):
    team: str
    n: int
    rows: list[Tv6HalftimeRow]
    second_half_goal_share: float | None = None
    second_half_conceded_share: float | None = None


class Tv6HalftimePanel(BaseModel):
    status: Tv6PanelStatus
    seasons: list[str] = Field(default_factory=list)
    league_second_half_share: float | None = None
    home: Tv6TeamHalftime | None = None
    away: Tv6TeamHalftime | None = None


# ---------- Bảng 8 · Kỷ luật và trọng tài ----------
class Tv6TeamDiscipline(BaseModel):
    team: str
    n: int
    fouls_pg: float | None = None
    fouls_against_pg: float | None = None
    yellow_pg: float | None = None
    red_pg: float | None = None


class Tv6RefereeProfile(BaseModel):
    name: str
    n: int
    yellow_pg: float | None = None
    red_pg: float | None = None
    fouls_pg: float | None = None
    home_win: float | None = None
    league_yellow_pg: float | None = None
    league_red_pg: float | None = None
    league_fouls_pg: float | None = None
    league_home_win: float | None = None
    seasons: str | None = None


class Tv6DisciplinePanel(BaseModel):
    status: Tv6PanelStatus
    scope: str | None = None
    home: Tv6TeamDiscipline | None = None
    away: Tv6TeamDiscipline | None = None
    league: Tv6TeamDiscipline | None = None
    referee: Tv6RefereeProfile | None = None
    referee_note: str | None = None


# ---------- Kiểm chứng sau trận ----------
class Tv6ActualStat(BaseModel):
    label: str
    home: str
    away: str


class Tv6ActualPanel(BaseModel):
    score: str
    halftime: str | None = None
    result: Literal["H", "D", "A"]
    referee: str | None = None
    stats: list[Tv6ActualStat] = Field(default_factory=list)


class Tv6PrematchResponse(BaseModel):
    match: Tv6MatchContext
    data_sources: Tv6DataSources
    form: Tv6FormPanel
    chances: Tv6ChancesPanel
    absences: Tv6AbsencePanel
    rest: Tv6RestPanel
    h2h: Tv6H2HPanel
    halftime: Tv6HalftimePanel
    discipline: Tv6DisciplinePanel
    actual: Tv6ActualPanel | None = None
