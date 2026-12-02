| task | baseline correct | candidate correct | baseline $/correct | candidate $/correct | change | baseline s/correct | candidate s/correct |
|---|---|---|---|---|---|---|---|
| ai-sdk | 3/3 | 3/3 | $1.17 | $0.55 | -53% | 183 | 103 |
| marked | 3/3 | 3/3 | $1.02 | $0.54 | -46% | 201 | 121 |
| msw | 3/3 | 3/3 | $0.30 | $0.38 | +27% | 55 | 80 |
| next16 | 3/3 | 3/3 | $0.79 | $0.75 | -5% | 159 | 174 |
| tailwind | 3/3 | 3/3 | $0.29 | $0.30 | +4% | 48 | 48 |
| express | 3/3 | 3/3 | $0.27 | $0.25 | -9% | 44 | 38 |
| **all 6** | 18/18 | 18/18 | $0.64 | $0.46 | -28% | 115 | 94 |

baseline version(s): 0.5.2/0.5.3; candidate version(s): 0.6.0
Ship rule: cheaper per correct result on 4/6 tasks (need ≥4); less accurate on: none.
VERDICT: SHIP
