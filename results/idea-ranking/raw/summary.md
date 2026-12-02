| task | setup | runs | correct | cost / run | **cost / correct** | time / correct | turns (mean) | failures |
|---|---|---|---|---|---|---|---|---|
| ai-sdk | none | 3 | 2/3 | $1.06 | **$1.59** | 350 s | 36.3 | outdated_major |
| ai-sdk | oneshot | 3 | 3/3 | $1.17 | **$1.17** | 183 s | 45.0 | – |
| ai-sdk | oneshot-nonotes | 3 | 3/3 | $1.46 | **$1.46** | 247 s | 49.7 | – |
| marked | none | 3 | 3/3 | $0.68 | **$0.68** | 148 s | 18.7 | – |
| marked | oneshot | 3 | 3/3 | $1.02 | **$1.02** | 201 s | 27.0 | – |
| marked | oneshot-nonotes | 3 | 3/3 | $0.92 | **$0.92** | 198 s | 25.0 | – |
| model-thinking | none | 5 | 4/5 | $1.68 | **$2.11** | 274 s | 29.8 | wrong_params |
| model-thinking | oneshot | 3 | 3/3 | $1.85 | **$1.85** | 257 s | 30.7 | – |
| model-thinking | oneshot-models | 5 | 3/5 | $0.80* | **$1.33*** | 564 s | 26.3 | agent_timeout, wrong_params |
| msw | none | 3 | 3/3 | $0.59 | **$0.59** | 110 s | 23.0 | – |
| msw | oneshot | 3 | 3/3 | $0.30 | **$0.30** | 55 s | 12.3 | – |
| msw | oneshot-nonotes | 3 | 2/3 | $0.53 | **$0.79** | 151 s | 20.7 | wrong_behavior |
| niche-packages | none | 3 | 3/3 | $0.71 | **$0.71** | 184 s | 26.3 | – |
| niche-packages | oneshot | 3 | 3/3 | $0.64 | **$0.64** | 113 s | 32.0 | – |
| zod | none | 3 | 3/3 | $0.22 | **$0.22** | 37 s | 9.3 | – |
| zod | usersetup | 3 | 3/3 | $0.72 | **$0.72** | 61 s | 15.3 | – |

Idea 1 pooled (ai-sdk + marked + msw):
| setup | runs | correct | **cost / correct** | time / correct |
|---|---|---|---|---|
| none | 9 | 8/9 | **$0.88** | 184 s |
| oneshot-nonotes | 9 | 8/9 | **$1.09** | 204 s |
| oneshot | 9 | 9/9 | **$0.83** | 146 s |

Per-run cost ($) by group:
- ai-sdk|none: 0.59✗, 1.17, 1.43
- ai-sdk|oneshot: 0.99, 1.37, 1.15
- ai-sdk|oneshot-nonotes: 0.87, 1.50, 2.01
- marked|none: 0.46, 0.58, 1.01
- marked|oneshot: 1.02, 1.10, 0.93
- marked|oneshot-nonotes: 0.50, 1.11, 1.16
- model-thinking|none: 1.97, 1.30, 2.04, 1.29✗, 1.83
- model-thinking|oneshot: 1.73, 1.93, 1.89
- model-thinking|oneshot-models: 1.17, 0.67, 0.28*✗, 0.65✗, 1.23
- msw|none: 0.57, 0.64, 0.57
- msw|oneshot: 0.33, 0.26, 0.32
- msw|oneshot-nonotes: 0.77, 0.44, 0.38✗
- niche-packages|none: 0.70, 0.70, 0.73
- niche-packages|oneshot: 0.58, 0.66, 0.66
- zod|none: 0.20, 0.25, 0.23
- zod|usersetup: 0.71, 0.88, 0.59
