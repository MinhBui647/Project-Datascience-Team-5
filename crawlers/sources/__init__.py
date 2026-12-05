"""Public CI crawler sources and their factory registry.

Only HTTP/CI sources live here. Browser/local implementations live under
``crawlers/private_crawlers`` and are loaded lazily by profile, never
imported from this package.
"""

from __future__ import annotations

from typing import Callable

from crawlers.contracts.adapters import CrawlerSourceAdapter

from .budget import acquire, limiter_for
from .football_data import FootballDataSource
from .fpl import FplSource
from .open_meteo import OpenMeteoSource


def source_factories() -> dict[str, Callable[[], CrawlerSourceAdapter]]:
    """Map CI ``source_id`` to a zero-argument adapter factory."""
    return {
        "football_data": FootballDataSource,
        "fpl": FplSource,
        "open_meteo": OpenMeteoSource,
    }


def ci_source_ids() -> tuple[str, ...]:
    return tuple(source_factories())


__all__ = [
    "FootballDataSource",
    "FplSource",
    "OpenMeteoSource",
    "acquire",
    "ci_source_ids",
    "limiter_for",
    "source_factories",
]
