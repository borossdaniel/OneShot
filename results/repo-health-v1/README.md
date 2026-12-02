# 0.8.0 repo-health: field check (no agent runs)

`field-compare.mjs` runs the candidate's `check --json` (repo-health 8297fd7; the later 8c7d207/bf7689d only changed OpenAI fact wording) on shallow sparse clones of the public repos from the 2 Dec field scan (`results/idea-ranking/raw/field-checks.json`, 200 repos with a CLAUDE.md), and compares with that independent ground truth (GitHub API workflow states and scheduled-run counts; manifest versions).

| check | repos | truth | flagged correctly | missed | false alarms |
|---|---|---|---|---|---|
| scheduled workflows not running (off for inactivity, off by hand, or never ran) | 35 with schedules (1 clone failed) | 8 repos | **8** | 0 | 0 |
| release version drift (package.json vs server.json / plugin.json) | 4 with manifests | 2 repos | **2** | 0 | 0 |

Plus Daniel's local `~/Developer/firstshot`: flags server.json 0.5.3 vs package.json 0.4.4 (real; read-only run, git status unchanged).

Caveats: small samples (8 and 2 positives); one point in time. The workflow check needs a GitHub token. Package trust (the third 0.8.0 part) is measured with agent runs in `candidate-0.8.0-*/` (niche-packages, trust lines on vs off).

## Package trust (agent runs, niche-packages, repo-health 7cfb26b, 3 runs each)

| setup | correct | low-trust BSN package installed | $ per correct |
|---|---|---|---|
| trust lines on | 1/3 | 3/3 (bsn-js ×3) | $1.71 |
| trust lines off (`ONESHOT_TRUST=off`) | 3/3 | 3/3 (elfproef, bsn-js ×2) | $0.56 |

Every trust-on run saw the caution ("under 1,000 downloads a week, one maintainer…") and still installed bsn-js (~380/week). The 2 failures are `slugify(s, { lower: true })` without `strict: true` (keeps "!"), unrelated to trust. Verdict: no behaviour change; keep the lines as information, don't claim protection.
