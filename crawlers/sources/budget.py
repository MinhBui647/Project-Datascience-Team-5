"""Shared rate limiter / budget across daily, history and local crawlers.

One in-process registry keyed by host so the same source is never hit harder than
the configured budget even when different run scopes are scheduled together.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field


@dataclass
class TokenBucket:
    rate_per_sec: float
    burst: float
    tokens: float = field(default=0.0)
    updated: float = field(default=0.0)
    lock: threading.Lock = field(default_factory=threading.Lock)

    def acquire(self, timeout: float = 30.0) -> None:
        with self.lock:
            if self.updated == 0.0:
                self.tokens = self.burst
                self.updated = time.monotonic()
            deadline = time.monotonic() + timeout
            while True:
                now = time.monotonic()
                self.tokens = min(self.burst, self.tokens + (now - self.updated) * self.rate_per_sec)
                self.updated = now
                if self.tokens >= 1.0:
                    self.tokens -= 1.0
                    return
                if now >= deadline:
                    raise TimeoutError("rate-limit budget exceeded while waiting for a token")
                time.sleep(min(0.25, (1.0 - self.tokens) / max(self.rate_per_sec, 0.001)))


_REGISTRY: dict[str, TokenBucket] = {}
_REGISTRY_LOCK = threading.Lock()

DEFAULT_RATES: dict[str, tuple[float, float]] = {
    "www.football-data.co.uk": (1.0, 3.0),   # 1 rps, burst 3
    "fantasy.premierleague.com": (1.0, 3.0),
    "archive-api.open-meteo.com": (3.0, 6.0),
}


def limiter_for(host: str, *, rate_per_sec: float | None = None, burst: float | None = None) -> TokenBucket:
    with _REGISTRY_LOCK:
        if host not in _REGISTRY:
            default_rate, default_burst = DEFAULT_RATES.get(host, (2.0, 4.0))
            _REGISTRY[host] = TokenBucket(rate_per_sec=rate_per_sec or default_rate,
                                          burst=burst or default_burst)
        return _REGISTRY[host]


def acquire(host: str) -> None:
    limiter_for(host).acquire()