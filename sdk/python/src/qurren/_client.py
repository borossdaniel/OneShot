import json
import os
import random
import socket
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any, cast
from urllib.parse import quote

from ._errors import QurrenError, parse_retry_after
from ._types import ApiInfo, CallInfo, CheckFile, CheckResult, Ecosystem, FactsResponse, FactTopic, PackageInfo, Usage

__version__ = "0.1.0"
DEFAULT_BASE_URL = "https://api.qurren.com"

MAX_RETRIES = 2
"""Retries happen only on 429 and 5xx, never more than this many times."""
MAX_RETRY_AFTER_SECONDS = 60
"""A Retry-After longer than this is not waited out: the error is raised instead."""


@dataclass
class HttpRequest:
    method: str
    url: str
    headers: dict[str, str]
    body: bytes | None
    timeout: float


@dataclass
class HttpResponse:
    status: int
    body: bytes
    headers: dict[str, str] = field(default_factory=dict)
    """Header names in lower case."""


Transport = Callable[[HttpRequest], HttpResponse]
"""Sends one request and returns the answer, for any status. Raises OSError (or TimeoutError) when no answer came."""


def urllib_transport(req: HttpRequest) -> HttpResponse:
    """The default transport: the standard library's urllib, no dependencies."""
    r = urllib.request.Request(req.url, data=req.body, headers=req.headers, method=req.method)
    try:
        with urllib.request.urlopen(r, timeout=req.timeout) as res:
            return HttpResponse(res.status, res.read(), {k.lower(): v for k, v in res.headers.items()})
    except urllib.error.HTTPError as e:
        with e:
            return HttpResponse(e.code, e.read(), {k.lower(): v for k, v in e.headers.items()})


def package_path(name: str) -> str:
    """Each segment encoded; "/" and a leading "@" kept, so "@supabase/supabase-js" stays as it is."""
    parts = [quote(s, safe="") for s in name.strip().split("/")]
    return "/".join("@" + p[3:] if p.startswith("%40") else p for p in parts)


def _int(v: str | None) -> int | None:
    try:
        return int(v) if v not in (None, "") else None
    except ValueError:
        return None


class Qurren:
    """Client for the Qurren API.

    Args:
        api_key: defaults to the QURREN_API_KEY environment variable.
        base_url: defaults to QURREN_BASE_URL, then https://api.qurren.com.
        timeout: seconds per attempt (default 60: a check can take up to a minute).
        max_retries: retries on 429 and 5xx, 0 to 2 (default 2).
        transport: your own HTTP function (for proxies or tests); defaults to urllib.
        sleep: how to wait between retries; only for tests.
    """

    def __init__(
        self,
        api_key: str | None = None,
        base_url: str | None = None,
        timeout: float = 60.0,
        *,
        max_retries: int = MAX_RETRIES,
        transport: Transport | None = None,
        sleep: Callable[[float], None] | None = None,
    ):
        self._api_key = api_key if api_key is not None else os.environ.get("QURREN_API_KEY")
        self.base_url = (base_url or os.environ.get("QURREN_BASE_URL") or DEFAULT_BASE_URL).rstrip("/")
        self.timeout = timeout
        self.max_retries = min(max(max_retries, 0), MAX_RETRIES)
        self._transport = transport or urllib_transport
        self._sleep = sleep or time.sleep
        self.last_call: CallInfo | None = None
        """Usage headers of the last response (billed, free calls left, rate limit)."""

    def __repr__(self) -> str:
        return f"Qurren(base_url={self.base_url!r})"

    def info(self) -> ApiInfo:
        """GET /v1: name, endpoints and prices. Free, no key needed."""
        return cast(ApiInfo, self._request("GET", "/v1"))

    def facts(self, topic: FactTopic | None = None) -> FactsResponse:
        """GET /v1/facts: newest models, runtimes, GitHub Actions majors, retirements. Paid."""
        q = f"?topic={quote(topic, safe='')}" if topic else ""
        return cast(FactsResponse, self._request("GET", f"/v1/facts{q}"))

    def package(self, name: str, ecosystem: Ecosystem | None = None) -> PackageInfo:
        """GET /v1/packages/{name}: latest version and risk. Scoped npm names work as they are. Paid."""
        if not isinstance(name, str) or not name.strip():
            raise ValueError("package() needs a package name")
        q = f"?ecosystem={quote(ecosystem, safe='')}" if ecosystem else ""
        return cast(PackageInfo, self._request("GET", f"/v1/packages/{package_path(name)}{q}"))

    def check(
        self,
        files: Mapping[str, str] | Sequence[CheckFile] | None = None,
        manifest: Mapping[str, Any] | None = None,
    ) -> CheckResult:
        """POST /v1/check: outdated packages, retired models, end-of-life runtimes, old GitHub Actions. Paid.

        files: {"package.json": "…"} or [{"path": "package.json", "content": "…"}].
        manifest: a package.json as a dict (checked as package.json).
        """
        if files is None and manifest is None:
            raise ValueError("check() needs files or a manifest")
        body: dict[str, Any] = {}
        if files is not None:
            body["files"] = dict(files) if isinstance(files, Mapping) else [dict(f) for f in files]
        if manifest is not None:
            body["manifest"] = dict(manifest)
        return cast(CheckResult, self._request("POST", "/v1/check", body))

    def usage(self) -> Usage:
        """GET /v1/usage: this key's account usage for the month. Free (not counted as a call)."""
        return cast(Usage, self._request("GET", "/v1/usage"))

    def _request(self, method: str, path: str, body: Any = None) -> Any:
        headers = {"accept": "application/json", "user-agent": f"qurren-python/{__version__}"}
        if self._api_key:
            headers["authorization"] = f"Bearer {self._api_key}"
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["content-type"] = "application/json"
        req = HttpRequest(method, self.base_url + path, headers, data, self.timeout)

        attempt = 0
        while True:
            try:
                res = self._transport(req)
            except (TimeoutError, socket.timeout) as e:
                raise QurrenError(0, "timeout", f"No answer from {self.base_url} within {self.timeout} s") from e
            except urllib.error.URLError as e:
                if isinstance(e.reason, (TimeoutError, socket.timeout)):
                    raise QurrenError(0, "timeout", f"No answer from {self.base_url} within {self.timeout} s") from e
                raise QurrenError(0, "network_error", f"Could not reach {self.base_url}: {e.reason}") from e
            except OSError as e:
                raise QurrenError(0, "network_error", f"Could not reach {self.base_url}: {e}") from e

            h = {k.lower(): v for k, v in res.headers.items()}
            billed = h.get("x-qurren-billed")
            self.last_call = CallInfo(
                status=res.status,
                billed=None if billed is None else billed == "1",
                free_calls_left=_int(h.get("x-qurren-free-calls-left")),
                rate_limit=_int(h.get("x-ratelimit-limit")),
                rate_limit_remaining=_int(h.get("x-ratelimit-remaining")),
            )
            if 200 <= res.status < 300:
                try:
                    return json.loads(res.body)
                except ValueError as e:
                    raise QurrenError(res.status, "bad_response", "The API answered with something that is not JSON") from e

            err = _to_error(res.status, res.body, h)
            retryable = res.status == 429 or res.status >= 500
            if not retryable or attempt >= self.max_retries:
                raise err
            if err.retry_after is not None and err.retry_after > MAX_RETRY_AFTER_SECONDS:
                raise err
            backoff = 0.5 * 2**attempt + random.random() * 0.25
            self._sleep(err.retry_after if err.retry_after is not None else backoff)
            attempt += 1


def _to_error(status: int, raw: bytes, headers: dict[str, str]) -> QurrenError:
    retry_after = parse_retry_after(headers.get("retry-after"))
    text = raw.decode("utf-8", errors="replace")
    try:
        e = json.loads(text).get("error")
        if isinstance(e, dict) and isinstance(e.get("code"), str):
            msg = e.get("message")
            docs = e.get("docs")
            return QurrenError(
                status,
                e["code"],
                msg if isinstance(msg, str) else e["code"],
                retry_after,
                docs if isinstance(docs, str) else None,
            )
    except (ValueError, AttributeError):
        pass  # not JSON (e.g. a proxy's error page)
    return QurrenError(status, f"http_{status}", f"HTTP {status}: {text[:200]}".strip(), retry_after)
