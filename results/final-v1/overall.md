| setup | runs | correct | cost / correct | time / correct | cost / run |
|---|---|---|---|---|---|
| no help | 60 | 17/60 (28%) | $1.32 | 243 s | $0.37 |
| look it up (web) | 60 | 54/60 (90%) | $0.51 | 85 s | $0.46 |
| OneShot 0.4.x | 60 | 60/60 (100%) | $0.32 | 53 s | $0.32 |
| OneShot final (0.9.0) | 18 | 18/18 (100%) | $0.39 | 70 s | $0.39 |

Per task, correct (cost / correct):
| task | no help | look it up (web) | OneShot 0.4.x | OneShot final (0.9.0) |
|---|---|---|---|---|
| live-claude-model | 0/10 ($–) | 6/10 ($0.65) | 10/10 ($0.28) | 3/3 ($0.32) |
| live-openai-model | 8/10 ($0.64) | 9/10 ($0.49) | 10/10 ($0.31) | 3/3 ($0.43) |
| live-gh-actions | 0/10 ($–) | 10/10 ($0.39) | 10/10 ($0.25) | 3/3 ($0.26) |
| live-dockerfile | 4/10 ($0.79) | 10/10 ($0.38) | 10/10 ($0.36) | 3/3 ($0.35) |
| live-py-ci | 0/10 ($–) | 10/10 ($0.61) | 10/10 ($0.38) | 3/3 ($0.49) |
| live-py-dockerfile | 5/10 ($1.07) | 9/10 ($0.59) | 10/10 ($0.35) | 3/3 ($0.47) |
