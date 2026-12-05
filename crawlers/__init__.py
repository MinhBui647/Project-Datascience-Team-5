"""EPL crawler package.

One dispatcher (``run.py``) with one implementation per source under ``sources/``:
  - CI sources (``football_data``, ``fpl``, ``open_meteo``) run over plain HTTP.
  - Local browser sources (``fotmob``, ``whoscored``) live in the internal
    ``private_crawlers`` subtree and are loaded lazily by profile.
"""
