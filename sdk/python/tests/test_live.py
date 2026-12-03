"""Live tests against https://api.qurren.com (or QURREN_BASE_URL).

The free tests always run. Paid tests (5 billed calls; usage is free) run only when QURREN_API_KEY is set.
Run from sdk/python:  PYTHONPATH=src python3 -m unittest tests.test_live -v
"""

import os
import re
import unittest

from qurren import Qurren, QurrenError

paid = unittest.skipUnless(os.environ.get("QURREN_API_KEY"), "QURREN_API_KEY not set")


class Free(unittest.TestCase):
    def test_info(self):
        info = Qurren(api_key="").info()
        self.assertEqual(info["name"], "Qurren API")
        self.assertIsInstance(info["freeCalls"], int)
        ids = [e["id"] for e in info["endpoints"]]
        for want in ("facts", "packages", "check"):
            self.assertIn(want, ids)
        for e in info["endpoints"]:
            self.assertIsInstance(e["pricePerCallEur"], float)

    def test_missing_key(self):
        with self.assertRaises(QurrenError) as cm:
            Qurren(api_key="", max_retries=0).facts()
        self.assertEqual((cm.exception.status, cm.exception.code), (401, "missing_key"))

    def test_malformed_key(self):
        q = Qurren(api_key="not-a-key", max_retries=0)
        with self.assertRaises(QurrenError) as cm:
            q.facts()
        self.assertEqual((cm.exception.status, cm.exception.code), (401, "invalid_key"))
        # /v1/usage answers missing_key (not invalid_key) for a key that isn't in the qk_ format (API as of 3 Dec 2026).
        with self.assertRaises(QurrenError) as cm:
            q.usage()
        self.assertEqual(cm.exception.status, 401)


@paid
class Paid(unittest.TestCase):
    def test_facts_runtimes(self):
        f = Qurren().facts("runtimes")
        self.assertEqual(f["topic"], "runtimes")
        self.assertIsInstance(f["runtimes"]["node"]["ltsMajor"], int)

    def test_packages(self):
        q = Qurren()
        p = q.package("@supabase/supabase-js")
        self.assertEqual(p["package"], "@supabase/supabase-js")
        self.assertTrue(p["exists"])
        self.assertEqual(q.package("pydantic", ecosystem="pypi")["ecosystem"], "pypi")

    def test_check(self):
        q = Qurren()
        a = q.check({"package.json": '{"dependencies":{"zod":"^3.0.0"}}'})
        self.assertEqual(a["summary"]["filesChecked"], 1)
        b = q.check(manifest={"dependencies": {"zod": "^3.0.0"}})
        self.assertIsInstance(b["ok"], bool)

    def test_usage(self):
        self.assertTrue(re.fullmatch(r"\d{4}-\d{2}", Qurren().usage()["month"]))


if __name__ == "__main__":
    unittest.main()
