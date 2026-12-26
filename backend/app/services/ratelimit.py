import time
from collections import defaultdict, deque

from app.errors import AppError

_attempts: dict[str, deque] = defaultdict(deque)


def check(key: str, limit: int, seconds: int) -> None:
    """Counts in this process only. Behind several workers, move this to Redis."""
    moment, recent = time.monotonic(), _attempts[key]
    while recent and recent[0] < moment - seconds:
        recent.popleft()
    if len(recent) >= limit:
        raise AppError(429, "too_many_attempts", "Too many attempts, try again later")
    recent.append(moment)


def clear(key: str) -> None:
    _attempts.pop(key, None)
