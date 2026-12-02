# Release check: release-0.6.0 at f74967a (all passing features in one version), 2 Dec

Fix for the 0.9.0 regression: current_facts short by default (only the providers/actions the project uses, one source per block); package trust off by default.

Six live tasks x 3 (`overall.md`, `node results/final-v1/compare-live.mjs results/release-v1/oneshot-0.6.0-f74967a "..."`):

| setup | correct | $ per correct | s per correct | turns |
|---|---|---|---|---|
| no help (live-v2) | 17/60 | $1.32 | 243 | |
| look it up, web (live-v2) | 54/60 | $0.51 | 85 | |
| OneShot 0.4.x (live-v2) | 60/60 | $0.32 | 53 | 14.2 |
| OneShot 0.9.0 (final-v1) | 18/18 | $0.39 | 70 | 16.4 |
| **release 0.6.0 f74967a** | **18/18** | **$0.34** | **60** | 14.9 |

Regression mostly fixed: -13% cost and -14% time vs 0.9.0; +6% cost / +13% time vs 0.4.x (within noise at 3 runs per task). vs look it up: -33% cost, -29% time per correct result.

Claude model-facts task x 3 (short default answer; agents asked topic "models" 5 times, check_request 2-3 calls per run): 3/3, $0.84 per correct, 158 s (0.7.0: 5/5, $0.75, 130 s; within noise, one run $1.27).
