"""Crawl source coverage only; not Silver publication quality."""
def compute_coverage_mode(sources_present, buckets=('26_27',)):
    present = set(sources_present)
    required = {'football_data', 'fotmob'} if set(buckets) == {'history'} else {'football_data', 'fpl', 'open_meteo', 'fotmob', 'whoscored'}
    missing = tuple(sorted(required - present))
    mode = 'full' if not missing else 'ci_only' if present and present <= {'football_data', 'fpl', 'open_meteo'} else 'degraded'
    return mode, missing
