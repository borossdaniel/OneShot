"""Check a project's manifests and CI files for outdated packages, retired models and old runtimes.

Needs QURREN_API_KEY (1 call). Run from sdk/python:  PYTHONPATH=src python3 examples/check_project.py [project-dir]
"""

import sys
from pathlib import Path

from qurren import Qurren

root = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
candidates = ["package.json", "requirements.txt", "pyproject.toml", "Dockerfile", ".github/workflows/ci.yml"]
files = {p: (root / p).read_text(encoding="utf-8") for p in candidates if (root / p).is_file()}
if not files:
    sys.exit(f"None of {', '.join(candidates)} found in {root}")

report = Qurren().check(files)
s = report["summary"]
print("All current." if report["ok"] else f"{s['errors']} errors, {s['warnings']} warnings")
for o in report["outdated"]:
    print(f"  {o['name']} {o['declared']} -> {o['latest']}: {o['fix']}")
for f in report["findings"]:
    print(f"  [{f['level']}] {f.get('file', '')}:{f.get('line', '')} {f['message']}")
sys.exit(0 if report["ok"] else 1)
