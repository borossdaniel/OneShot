"""Free, no key needed: what the API offers and what it costs.

Run from sdk/python:  PYTHONPATH=src python3 examples/info.py   (or after: pip install ./sdk/python)
"""

from qurren import Qurren

info = Qurren().info()
print(f"{info['name']}: {info['freeCalls']} free calls, then")
for e in info["endpoints"]:
    print(f"  {e['method']} {e['path']}  €{e['pricePerCallEur']} per call")
