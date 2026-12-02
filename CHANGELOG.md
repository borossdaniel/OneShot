# Changelog

## 0.6.0 (unreleased)

One release for four features that were built and measured separately as preview branches (`trust-and-cards`, `model-facts`, `repo-health`, `doctor`). Every number below is from Claude Code with Sonnet, one fresh empty folder per run, graded by a hidden test; raw runs are on the `idea-ranking` branch under `results/`.

### Package notes after an install
- When the agent installs one of 32 packages with a recent breaking change, a PostToolUse hook (Claude Code) adds two or three short lines: what changed, the working pattern, how to test without a key. Each line starts with the version it applies to and ends with its official source. `check_package` returns the same notes for other agents.
- Wording is calm and neutral on purpose: an earlier, assertive version made agents suspect prompt injection and re-check on the web.
- Every fact OneShot returns (versions, runtimes, Actions, models) names its source and the day it was checked.
- Measured (6 tasks, 3 runs each, vs 0.5.3): 18 of 18 correct on both; cost per correct result $0.46 vs $0.64 (−28%), time 94 s vs 115 s (−18%). AI SDK −53%, marked −46%; the other four within noise. `results/cards-v1/`.
- Off: `ONESHOT_NOTES=off`.

### Model facts and `check_request`
- `current_facts` now includes each current Claude and GPT model's price, context and output limits, and the documented 400 rules (thinking, sampling parameters, effort, prefill, tool choice), checked against the official docs.
- New MCP tool and CLI command `check_request`: checks a Claude or OpenAI request body offline (no key, nothing sent) and returns "accepted" or the exact documented error, plus an estimated cost.
- Measured: PENDING (results/model-facts-v1).
- Off: `ONESHOT_MODEL_DETAILS=off`, `ONESHOT_CHECK_REQUEST=off`.

### Repo health
- `check_project` flags scheduled GitHub workflows that stopped running (disabled for inactivity, disabled by hand, or never ran); skipped without a GitHub token or network.
- Release consistency: `package.json`, `server.json` (and its `packages[]`), plugin manifests and `package-lock.json` must carry the same version.
- `check_package` adds weekly downloads, age and maintainer count, with a caution for packages with very few users or a single maintainer.
- Measured (200 public repos with a CLAUDE.md, against the GitHub API): 8 of 8 stopped scheduled workflows and 2 of 2 version mismatches flagged, no false alarms. Package trust: PENDING. `results/repo-health-v1/`.
- Off: `ONESHOT_WORKFLOWS=off`, `ONESHOT_RELEASE_CHECK=off`, `ONESHOT_TRUST=off`.

### `oneshot-agent doctor`
- Read-only report of what Claude Code loads into every session (plugins, skills, MCP servers, hooks, memory files), the tokens each part adds and which parts the last 14 days of sessions never used. `--measure` runs two one-line turns with the user's default model for the exact difference; `--json` for scripts.
- Measured on a real setup: it named the one plugin responsible; turning only that plugin off removed 70–100% of the extra tokens (50–55K → 38–42K prompt tokens per turn on Sonnet, clean Claude Code 37.8K). `results/doctor-v1/`.

### Other
- Package exports for programmatic use: `oneshot-agent/advisor`, `/livefacts`, `/cards`, `/requests`, `/repohealth` and `/package.json` (used by the hosted API instead of internal file paths).
- New package note: slugify (`strict: true` removes `!` and other punctuation), from failures in the package-trust runs.
