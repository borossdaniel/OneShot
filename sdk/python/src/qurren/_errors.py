import math
import re
import time
from email.utils import parsedate_to_datetime


class QurrenError(Exception):
    """Raised for every non-200 answer, and for timeouts and network failures (status 0).

    Attributes:
        status: HTTP status; 0 when no answer came back.
        code: stable code from the API's error body, e.g. "need_card" or "rate_limited";
            "timeout", "network_error" or "bad_response" from the client; "http_<status>" when the body was not JSON.
        message: what went wrong.
        retry_after: seconds to wait, from the Retry-After header (429 and 503); None otherwise.
        docs: link to the docs from the error body, when given.
    """

    def __init__(self, status: int, code: str, message: str, retry_after: float | None = None, docs: str | None = None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.retry_after = retry_after
        self.docs = docs

    def __str__(self) -> str:
        return f"{self.status} {self.code}: {self.message}"

    def __repr__(self) -> str:
        return f"QurrenError(status={self.status!r}, code={self.code!r}, message={self.message!r}, retry_after={self.retry_after!r})"


def parse_retry_after(value: str | None, now: float | None = None) -> float | None:
    """Retry-After as seconds: a number of seconds or an HTTP date. None when absent or unreadable."""
    if value is None or not value.strip():
        return None
    v = value.strip()
    if re.fullmatch(r"\d+(\.\d+)?", v):
        return float(v)
    try:
        when = parsedate_to_datetime(v).timestamp()
    except (TypeError, ValueError, IndexError):
        return None
    return float(max(0, math.ceil(when - (time.time() if now is None else now))))
