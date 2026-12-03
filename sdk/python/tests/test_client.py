"""Unit tests with a mocked transport: no network.

Run from sdk/python:  PYTHONPATH=src python3 -m unittest discover -s tests -v   (pytest works too)
"""

import json
import socket
import unittest
import urllib.error

from qurren import HttpRequest, HttpResponse, Qurren, QurrenError, package_path, parse_retry_after

KEY = "qk_test_" + "a" * 32


def reply(status=200, body=None, headers=None):
    raw = body.encode() if isinstance(body, str) else json.dumps(body if body is not None else {}).encode()
    return HttpResponse(status, raw, {k.lower(): v for k, v in (headers or {}).items()})


def err(code, message=None):
    return {"error": {"code": code, "message": message or code, "docs": "/docs"}}


class Mock:
    def __init__(self, *replies, api_key=KEY, **kw):
        self.replies = list(replies)
        self.calls: list[HttpRequest] = []
        self.sleeps: list[float] = []
        self.client = Qurren(api_key=api_key, base_url="https://api.example.test/", transport=self, sleep=self.sleeps.append, **kw)

    def __call__(self, req: HttpRequest) -> HttpResponse:
        self.calls.append(req)
        r = self.replies.pop(0)
        if isinstance(r, BaseException):
            raise r
        return r

    def body(self, i):
        return json.loads(self.calls[i].body)


class Success(unittest.TestCase):
    def test_info(self):
        info = {"name": "Qurren API", "docs": "/docs", "auth": "…", "freeCalls": 100, "endpoints": []}
        m = Mock(reply(body=info))
        self.assertEqual(m.client.info(), info)
        self.assertEqual(m.calls[0].method, "GET")
        self.assertEqual(m.calls[0].url, "https://api.example.test/v1")
        self.assertEqual(m.calls[0].headers["authorization"], f"Bearer {KEY}")
        self.assertIsNone(m.calls[0].body)

    def test_no_key_no_header(self):
        m = Mock(reply(), api_key="")
        m.client.info()
        self.assertNotIn("authorization", m.calls[0].headers)

    def test_facts_topic(self):
        m = Mock(reply(body={"topic": "models"}), reply(body={"topic": "all"}))
        self.assertEqual(m.client.facts("models")["topic"], "models")
        m.client.facts()
        self.assertEqual(m.calls[0].url, "https://api.example.test/v1/facts?topic=models")
        self.assertEqual(m.calls[1].url, "https://api.example.test/v1/facts")

    def test_usage_headers(self):
        m = Mock(reply(headers={"X-Qurren-Billed": "1", "x-qurren-free-calls-left": "0", "x-ratelimit-limit": "600", "x-ratelimit-remaining": "12"}))
        m.client.facts()
        c = m.client.last_call
        self.assertEqual((c.status, c.billed, c.free_calls_left, c.rate_limit, c.rate_limit_remaining), (200, True, 0, 600, 12))

    def test_package_scoped_name(self):
        m = Mock(reply(), reply(), reply())
        m.client.package("@supabase/supabase-js")
        m.client.package("pydantic", ecosystem="pypi")
        m.client.package("pypi:requests")
        self.assertEqual(m.calls[0].url, "https://api.example.test/v1/packages/@supabase/supabase-js")
        self.assertEqual(m.calls[1].url, "https://api.example.test/v1/packages/pydantic?ecosystem=pypi")
        self.assertEqual(m.calls[2].url, "https://api.example.test/v1/packages/pypi%3Arequests")

    def test_package_path(self):
        self.assertEqual(package_path(" @types/node "), "@types/node")
        self.assertEqual(package_path("a b?c"), "a%20b%3Fc")
        with self.assertRaises(ValueError):
            Mock().client.package("  ")

    def test_check_files_dict(self):
        m = Mock(reply(body={"ok": True}))
        files = {"package.json": '{"dependencies":{"zod":"^3.0.0"}}', "src/a.ts": "x"}
        self.assertTrue(m.client.check(files)["ok"])
        self.assertEqual(m.calls[0].method, "POST")
        self.assertEqual(m.calls[0].url, "https://api.example.test/v1/check")
        self.assertEqual(m.calls[0].headers["content-type"], "application/json")
        self.assertEqual(m.body(0), {"files": files})

    def test_check_files_list(self):
        m = Mock(reply())
        files = [{"path": "requirements.txt", "content": "openai==1.0.0\n"}]
        m.client.check(files=files)
        self.assertEqual(m.body(0), {"files": files})

    def test_check_manifest(self):
        m = Mock(reply(), reply())
        manifest = {"dependencies": {"openai": "^4.0.0"}}
        m.client.check(manifest=manifest)
        m.client.check(files={"a.txt": "x"}, manifest=manifest)
        self.assertEqual(m.body(0), {"manifest": manifest})
        self.assertEqual(m.body(1), {"files": {"a.txt": "x"}, "manifest": manifest})

    def test_check_needs_input(self):
        m = Mock()
        with self.assertRaises(ValueError):
            m.client.check()
        self.assertEqual(m.calls, [])

    def test_usage(self):
        m = Mock(reply(body={"month": "2026-12", "monthlyCap": None}))
        self.assertEqual(m.client.usage()["month"], "2026-12")
        self.assertEqual(m.calls[0].url, "https://api.example.test/v1/usage")


class Errors(unittest.TestCase):
    def test_400_validation_not_retried(self):
        m = Mock(reply(400, err("bad_topic", "topic must be one of: all, models")))
        with self.assertRaises(QurrenError) as cm:
            m.client.facts("nope")  # type: ignore[arg-type]
        e = cm.exception
        self.assertEqual((e.status, e.code, e.message, e.docs, e.retry_after), (400, "bad_topic", "topic must be one of: all, models", "/docs", None))
        self.assertEqual(len(m.calls), 1)

    def test_401(self):
        m = Mock(reply(401, err("missing_key")), reply(401, err("invalid_key")))
        with self.assertRaises(QurrenError) as a:
            m.client.usage()
        with self.assertRaises(QurrenError) as b:
            m.client.facts()
        self.assertEqual((a.exception.status, a.exception.code), (401, "missing_key"))
        self.assertEqual((b.exception.status, b.exception.code), (401, "invalid_key"))
        self.assertEqual(len(m.calls), 2)

    def test_402_need_card_not_retried(self):
        m = Mock(reply(402, err("need_card"), {"x-qurren-free-calls-left": "0"}))
        with self.assertRaises(QurrenError) as cm:
            m.client.check({"package.json": "{}"})
        self.assertEqual((cm.exception.status, cm.exception.code), (402, "need_card"))
        self.assertEqual(len(m.calls), 1)
        self.assertEqual(m.client.last_call.free_calls_left, 0)

    def test_non_json_error(self):
        m = Mock(reply(404, "<html>not found</html>"))
        with self.assertRaises(QurrenError) as cm:
            m.client.info()
        self.assertEqual(cm.exception.code, "http_404")
        self.assertIn("not found", cm.exception.message)

    def test_bad_json_on_200(self):
        m = Mock(reply(200, "not json"))
        with self.assertRaises(QurrenError) as cm:
            m.client.info()
        self.assertEqual(cm.exception.code, "bad_response")

    def test_network_error_not_retried(self):
        m = Mock(urllib.error.URLError(ConnectionRefusedError("refused")))
        with self.assertRaises(QurrenError) as cm:
            m.client.info()
        self.assertEqual((cm.exception.status, cm.exception.code), (0, "network_error"))
        self.assertEqual(len(m.calls), 1)

    def test_timeout(self):
        for exc in (TimeoutError("timed out"), socket.timeout("timed out"), urllib.error.URLError(TimeoutError())):
            m = Mock(exc)
            with self.assertRaises(QurrenError) as cm:
                m.client.info()
            self.assertEqual((cm.exception.status, cm.exception.code), (0, "timeout"))


class Retries(unittest.TestCase):
    def test_429_retry_after_then_success(self):
        m = Mock(reply(429, err("rate_limited"), {"Retry-After": "3"}), reply(body={"topic": "all"}))
        self.assertEqual(m.client.facts()["topic"], "all")
        self.assertEqual(len(m.calls), 2)
        self.assertEqual(m.sleeps, [3.0])

    def test_429_gives_up_after_two_retries(self):
        r = reply(429, err("rate_limited"), {"retry-after": "1"})
        m = Mock(r, r, r)
        with self.assertRaises(QurrenError) as cm:
            m.client.facts()
        self.assertEqual((cm.exception.code, cm.exception.retry_after), ("rate_limited", 1.0))
        self.assertEqual(len(m.calls), 3)
        self.assertEqual(m.sleeps, [1.0, 1.0])

    def test_long_retry_after_not_waited(self):
        m = Mock(reply(429, err("rate_limited"), {"retry-after": "120"}))
        with self.assertRaises(QurrenError) as cm:
            m.client.facts()
        self.assertEqual(cm.exception.retry_after, 120.0)
        self.assertEqual((len(m.calls), m.sleeps), (1, []))

    def test_5xx_backoff_then_success(self):
        m = Mock(reply(502, err("upstream_failed")), reply(503, err("unavailable"), {"retry-after": "5"}), reply(body={"ok": True}))
        self.assertTrue(m.client.check(files=[{"path": "package.json", "content": "{}"}])["ok"])
        self.assertEqual(len(m.calls), 3)
        self.assertTrue(0.5 <= m.sleeps[0] < 0.75, m.sleeps)
        self.assertEqual(m.sleeps[1], 5.0)
        self.assertEqual(m.calls[2].body, m.calls[0].body)

    def test_5xx_every_time(self):
        r = reply(500, "oops")
        m = Mock(r, r, r)
        with self.assertRaises(QurrenError) as cm:
            m.client.info()
        self.assertEqual((cm.exception.status, cm.exception.code), (500, "http_500"))
        self.assertEqual(len(m.calls), 3)

    def test_max_retries_zero_and_clamped(self):
        m = Mock(reply(503, err("unavailable")), max_retries=0)
        with self.assertRaises(QurrenError):
            m.client.info()
        self.assertEqual(len(m.calls), 1)
        self.assertEqual(Qurren(max_retries=9).max_retries, 2)

    def test_parse_retry_after(self):
        self.assertIsNone(parse_retry_after(None))
        self.assertIsNone(parse_retry_after("garbage"))
        self.assertIsNone(parse_retry_after("-1"))
        self.assertEqual(parse_retry_after("7"), 7.0)
        now = 1796299200.0  # Thu, 03 Dec 2026 12:00:00 GMT
        self.assertEqual(parse_retry_after("Thu, 03 Dec 2026 12:00:10 GMT", now=now), 10.0)


class Config(unittest.TestCase):
    def test_base_url_trailing_slash(self):
        self.assertEqual(Qurren(base_url="http://localhost:3000///").base_url, "http://localhost:3000")


if __name__ == "__main__":
    unittest.main()
