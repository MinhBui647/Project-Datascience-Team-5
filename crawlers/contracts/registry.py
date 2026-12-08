from __future__ import annotations
from dataclasses import dataclass

@dataclass(frozen=True)
class SourceSpec:
    source_id: str
    scope: str
    crawl_active: bool
    requires_browser: bool
    seasons_covered: str
    bronze_prefixes: tuple[str, ...]
    target_staging_tables: tuple[str, ...]
    artifact_kinds: tuple[str, ...]
    notes: str = ''
SOURCE_REGISTRY: dict[str, SourceSpec] = {'football_data': SourceSpec(source_id='football_data', scope='ci', crawl_active=True, requires_browser=False, seasons_covered='2000/01+', bronze_prefixes=('raw_data/football_data_co_uk/', '2026_2027_new/'), target_staging_tables=('stg_matches',), artifact_kinds=('csv',), notes='Canonical official match outcomes, FT/HT scores, shots/cards, and bookmaker odds.'), 'fpl': SourceSpec(source_id='fpl', scope='ci', crawl_active=True, requires_browser=False, seasons_covered='2016/17+', bronze_prefixes=('raw_data/fpl_api/', '2026_2027_new/'), target_staging_tables=('stg_matches', 'stg_player_match_stats'), artifact_kinds=('api_json', 'csv'), notes='Public Fantasy Premier League bootstrap-static and fixtures feeds.'), 'open_meteo': SourceSpec(source_id='open_meteo', scope='ci', crawl_active=True, requires_browser=False, seasons_covered='2000/01+', bronze_prefixes=('raw_data/open_meteo/', '2026_2027_new/'), target_staging_tables=('stg_match_weather',), artifact_kinds=('api_json', 'csv'), notes='Hourly historical/forecast kickoff weather per stadium coordinates.'), 'fotmob': SourceSpec(source_id='fotmob', scope='local', crawl_active=True, requires_browser=True, seasons_covered='2010/11+', bronze_prefixes=('raw_data/sofascore/', '2026_2027_new/matches/fotmob/'), target_staging_tables=('stg_matches', 'stg_match_team_stats', 'stg_player_match_stats', 'stg_shots'), artifact_kinds=('response_body', 'api_json', 'extracted_json'), notes='Executed strictly via private local adapter package; never imported or run on public CI.'), 'whoscored': SourceSpec(source_id='whoscored', scope='local', crawl_active=True, requires_browser=True, seasons_covered='2026/27+', bronze_prefixes=('2026_2027_new/matches/whoscored/', '2026_2027_new/schedule_2627.json'), target_staging_tables=('stg_matches', 'stg_match_team_stats', 'stg_player_match_stats', 'stg_match_events', 'stg_shots', 'stg_player_availability'), artifact_kinds=('raw_html', 'api_json'), notes='Raw match HTML captures under 2026_2027_new/matches/whoscored/{played,upcoming}/ (plus compat flat copies) + schedule_2627.json; parsed offline in Stage.')}

def sources_for_scope(scope: str) -> tuple[SourceSpec, ...]:
    """Return registry specs matching ``scope`` without importing implementations."""
    return tuple((spec for spec in SOURCE_REGISTRY.values() if spec.scope == scope))

def active_sources_for_profile(profile: str) -> tuple[str, ...]:
    """Return enabled active crawler source IDs for ``profile``."""
    if profile == 'ci':
        return tuple((s.source_id for s in SOURCE_REGISTRY.values() if s.scope == 'ci' and s.crawl_active))
    if profile == 'local':
        return tuple((s.source_id for s in SOURCE_REGISTRY.values() if s.scope in ('ci', 'local') and s.crawl_active))
    if profile == 'history_restore':
        return ('football_data', 'fotmob')
    raise ValueError(f'Unknown crawl profile: {profile!r}')
