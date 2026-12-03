# Qurren SDK for Python

A small typed client for the [Qurren API](https://www.qurren.com/docs) (`https://api.qurren.com`): live facts for coding
agents, package lookups and project checks. Python 3.11+ (current is 3.15), standard library only: no runtime
dependencies.

> **Not published yet.** `qurren` is a placeholder distribution name: Daniel picks the final name before publishing
> (the `Private :: Do Not Upload` classifier blocks an accidental upload to PyPI). Types were matched by hand to the API
> docs and source on **3 Dec 2026**. Once the API serves `https://api.qurren.com/openapi.json`, regenerate or verify the
> types against it.

## Install from source

```sh
pip install ./sdk/python        # or: pip install -e ./sdk/python
```

## Quickstart

```python
from pathlib import Path
from qurren import Qurren

qurren = Qurren()  # reads QURREN_API_KEY from the environment
report = qurren.check({"package.json": Path("package.json").read_text()})
if not report["ok"]:
    print(report["outdated"], report["findings"])
```

`Qurren(api_key=None, base_url=None, timeout=60.0, *, max_retries=2, transport=None)`

| Argument | Default |
| --- | --- |
| `api_key` | `QURREN_API_KEY` environment variable |
| `base_url` | `QURREN_BASE_URL`, then `https://api.qurren.com` |
| `timeout` | 60 seconds per attempt |
| `max_retries` | 2 (0 to 2) |
| `transport` | urllib; pass your own `HttpRequest -> HttpResponse` function for proxies or tests |

Responses are plain dicts, typed with `TypedDict` (`ApiInfo`, `FactsResponse`, `PackageInfo`, `CheckResult`, `Usage`, …)
so editors and type checkers know every field.

Pricing: 100 free calls per account, then €0.005 per call for facts, packages and check. `info()` and `usage()` are free.
Keep keys on the server.

## Methods

### `info()` — free, no key

```python
info = qurren.info()
info["endpoints"]  # [{"id": "facts", "method": "GET", "path": "/v1/facts", "pricePerCallEur": 0.005}, …]
```

### `facts(topic=None)`

`topic` is `"all"` (default: everything except retirements), `"models"`, `"runtimes"`, `"github-actions"` or `"retirements"`.

```python
qurren.facts("models")["models"]["anthropic"]["newest"]           # ["claude-opus-5-5", …]
qurren.facts("runtimes")["runtimes"]["python"]["docker"]          # "python:3.15-slim"
qurren.facts("retirements")["retirements"]["models"]              # [{"model", "provider", "retires", "replacement", …}]
```

### `package(name, ecosystem=None)`

Scoped npm names work as they are (`/` is kept in the path). `ecosystem` is `"npm"` (default) or `"pypi"`.

```python
p = qurren.package("@supabase/supabase-js")
p["install"]     # "npm install @supabase/supabase-js@latest"
p["agentNotes"]  # known mistakes agents make with it
py = qurren.package("pydantic", ecosystem="pypi")
if not py["exists"]:
    print("no such package")  # still a 200
```

### `check(files=None, manifest=None)`

```python
qurren.check({"package.json": "…", ".github/workflows/ci.yml": "…"})              # {path: content}
qurren.check([{"path": "requirements.txt", "content": "openai==1.0.0\n"}])        # [{path, content}]
qurren.check(manifest={"dependencies": {"zod": "^3.0.0"}})                         # a package.json dict
```

Limits: 500 files, 512 KB per file, 3 MB in all. Don't send `node_modules`.

### `usage()` — free

```python
u = qurren.usage()
u["billedThisMonth"], u["costEurThisMonth"], u["freeLeft"]
```

### Usage headers

After every call, `qurren.last_call` is a `CallInfo(status, billed, free_calls_left, rate_limit, rate_limit_remaining)`
read from the `x-qurren-*` and `x-ratelimit-*` headers.

## Errors and retries

Every non-200 answer raises `QurrenError` with `status`, `code` (stable, from the API), `message`, `retry_after`
(seconds, from `Retry-After`) and `docs`. Timeouts and network failures raise with `status == 0` and code `timeout` or
`network_error`. Error calls are never billed.

```python
from qurren import QurrenError

try:
    qurren.facts()
except QurrenError as e:
    if e.code == "need_card":
        print("Add a card in the dashboard")
    else:
        raise
```

| Status | Codes |
| --- | --- |
| 400 | `bad_name` `bad_topic` `bad_ecosystem` `bad_files` `bad_manifest` `bad_path` `bad_json` `bad_body` `no_files` `duplicate_path` |
| 401 | `missing_key` `invalid_key` `key_expired` |
| 402 | `need_card` `payment_issue` `cap_reached` |
| 403 | `blocked` |
| 413 | `too_large` `too_many_files` `file_too_large` |
| 429 | `rate_limited` |
| 502 / 503 | `upstream_failed` / `unavailable` |

The client retries only on 429 and 5xx, at most 2 times. It waits `Retry-After` seconds when the API sends it
(and gives up at once if that is over 60 s), otherwise 0.5 s then 1 s plus a little jitter.

## Examples

Run from `sdk/python` (or drop `PYTHONPATH=src` after `pip install`):

- `PYTHONPATH=src python3 examples/info.py` — free, no key
- `PYTHONPATH=src python3 examples/package_and_facts.py` — 3 calls
- `PYTHONPATH=src python3 examples/check_project.py [dir]` — 1 call

## Tests

Standard library `unittest` (pytest also runs them):

```sh
PYTHONPATH=src python3 -m unittest tests.test_client -v   # unit tests, mocked transport, no network
PYTHONPATH=src python3 -m unittest tests.test_live -v     # GET /v1 and the free 401 paths on api.qurren.com
                                                          # (or QURREN_BASE_URL); paid calls only when
                                                          # QURREN_API_KEY is set (5 billed calls)
```
