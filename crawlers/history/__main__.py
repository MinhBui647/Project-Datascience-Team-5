"""Entrypoint for ``python -m crawlers.history``."""

from __future__ import annotations

from .crawl_historical import main

if __name__ == "__main__":
    raise SystemExit(main())
