| task | baseline correct | candidate correct | baseline $/correct | candidate $/correct | change | baseline s/correct | candidate s/correct |
|---|---|---|---|---|---|---|---|
| ai-sdk | 3/3 | 3/3 | $1.17 | $0.36 | -69% | 183 | 65 |
| marked | 3/3 | 3/3 | $1.02 | $0.47 | -54% | 201 | 99 |
| msw | 3/3 | 3/3 | $0.30 | $0.48 | +59% | 55 | 97 |
| next16 | 3/3 | 2/2 | $0.79 | $0.76 | -4% | 159 | 157 |
| tailwind | 3/3 | 0/0 | $0.29 | $∞ | – | 48 | ∞ |
| express | 3/3 | 0/0 | $0.27 | $∞ | – | 44 | ∞ |
| **all 6** | 18/18 | 11/11 | $0.64 | $0.49 | -23% | 115 | 100 |

baseline version(s): 0.5.2/0.5.3; candidate version(s): 0.6.0
Ship rule: cheaper per correct result on 3/6 tasks (need ≥4); less accurate on: none.
VERDICT: incomplete data
