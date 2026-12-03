"""Look up packages and today's facts before writing code. Needs QURREN_API_KEY (3 calls).

Run from sdk/python:  QURREN_API_KEY=qk_live_… PYTHONPATH=src python3 examples/package_and_facts.py
"""

import sys

from qurren import Qurren, QurrenError

qurren = Qurren()
try:
    for name, ecosystem in [("@supabase/supabase-js", "npm"), ("pydantic", "pypi")]:
        p = qurren.package(name, ecosystem=ecosystem)
        if p["exists"]:
            print(f"{p['package']}: {p['install']} (risk {p['risk']})")
        else:
            print(f"{p['package']} does not exist on {p['ecosystem']}")
        for note in p["agentNotes"]:
            print(f"  - {note}")
    facts = qurren.facts("models")
    for provider, m in facts.get("models", {}).items():
        print(f"{provider}: {', '.join(m['newest'])}")
    if qurren.last_call:
        print(f"Free calls left: {qurren.last_call.free_calls_left}")
except QurrenError as e:
    sys.exit(f"Qurren {e.status} {e.code}: {e.message}")
