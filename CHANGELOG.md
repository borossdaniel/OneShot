# Changelog

## 0.7.1

- Licence: FSL-1.1-MIT (Functional Source License, Fair Source) from 0.7.1; earlier versions remain MIT. Free to use, read and modify, including at work; not for a competing commercial product. Each version becomes MIT two years after its release.
- The facts feed (`www.qurren.com/facts.json`, read by the tools between releases) has terms of use: free through Qurren and for your own projects, including at work; reselling, redistributing or powering a competing product or data service needs a written licence. A `terms` field and a `Link` header point to https://www.qurren.com/terms#facts-feed. Research data on /data stays CC BY 4.0.

- Private package names stay on your machine: `check`, the check before "done" and `check_package` skip names whose scope maps to another registry in `.npmrc` / `.yarnrc.yml` (every npm name when the default registry is private), and Python names when the project or `pip.conf` uses a private index. `QURREN_PRIVATE=@acme,internal-lib,pypi:acme-core` adds more; `QURREN_REGISTRY` / `QURREN_PYPI` send lookups to your own registry instead.
- `qurren --help` says what `check` covers (manifests, workflows, Dockerfiles, runtimes, model names in source, release versions).
- The npm package no longer ships the benchmark tasks (`tasks/`); they stay in the repo for `qurren run` and `verify-tasks`.
- CI: tests on every push and pull request; releases publish to npm from GitHub Actions with provenance.

## 0.7.0

### Qurren Team
- `npx qurren setup --key qk_live_…` checks the key (free `GET /v1/usage`), keeps it in `~/.qurren/config.json` (only you can read it) and switches Claude Code, Cursor and Codex to the hosted server at `https://api.qurren.com/mcp`, so the team's usage shows in its dashboard. A refused key or an unreachable API changes nothing.
- In Claude Code the Qurren plugin stays on, so the check before "done" keeps running; with a key saved, its local server lists no tools, so the agent sees each tool once, from the hosted server.
- `npx qurren setup --remove` deletes the key and puts the local server back. Every file it edits is backed up first.
- `qurren doctor` says when Qurren Team is on.
- Backups made in the same second no longer overwrite each other.

## 0.6.0

### Renamed: OneShot is now Qurren
- npm package `qurren` (was `oneshot-agent`), command `qurren`, MCP server and Claude Code plugin `qurren` (`/plugin install qurren@qurren`), website qurren.com, repo borossdaniel/Qurren.
- `qurren setup` replaces old `oneshot` entries in Claude Code (plugin and marketplace), Codex (`[mcp_servers.oneshot]`) and Cursor (`mcp.json`), backing up every file it edits. `qurren init` replaces the old `.mcp.json` entry, hooks and CLAUDE.md/AGENTS.md line in a project.
- Settings are `QURREN_*`; an old `ONESHOT_*` variable still works when its `QURREN_*` twin isn't set. Team rules: `.qurren.json`, falling back to `.oneshot.json`. Local data: `~/.qurren`, or `~/.oneshot` on machines that already have it.
- The GitHub Action runs `qurren`; a `version:` input below 0.6 still runs `oneshot-agent`.
- `oneshot-agent` stays on npm (deprecated, pointing here); oneshotagent.dev redirects to qurren.com and keeps answering the API calls older versions make.

One release for four features that were built and measured separately as preview branches (`trust-and-cards`, `model-facts`, `repo-health`, `doctor`). Every number below is from Claude Code with Sonnet, one fresh empty folder per run, graded by a hidden test; raw runs are on the `idea-ranking` branch under `results/`.

### Package notes after an install
- When the agent installs one of 32 packages with a recent breaking change, a PostToolUse hook (Claude Code) adds two or three short lines: what changed, the working pattern, how to test without a key. Each line starts with the version it applies to and ends with its official source. `check_package` returns the same notes for other agents.
- Wording is calm and neutral on purpose: an earlier, assertive version made agents suspect prompt injection and re-check on the web.
- Every fact Qurren returns (versions, runtimes, Actions, models) names its source and the day it was checked.
- Measured (6 tasks, 3 runs each, vs 0.5.3): 18 of 18 correct on both; cost per correct result $0.46 vs $0.64 (−28%), time 94 s vs 115 s (−18%). AI SDK −53%, marked −46%; msw +27% (agents still re-check the rename in `node_modules`), the other three within noise. With the calm wording, 1 web lookup in 18 runs. `results/cards-v1/`.
- Off: `QURREN_NOTES=off`.

### Model facts and `check_request`
- `current_facts` now includes each current Claude and GPT model's price, context and output limits, and the documented 400 rules (thinking, sampling parameters, effort, prefill, tool choice), checked against the official docs.
- New MCP tool and CLI command `check_request`: checks a Claude or OpenAI request body offline (no key, nothing sent) and returns "accepted" or the exact documented error, plus an estimated cost.
- Measured, Claude task (5 runs each): 5/5 correct at $0.75 and 130 s per correct result. No help: 4/5, $2.11, 274 s. Model details without `check_request`: 5/5, $1.16, 220 s.
- Measured, OpenAI task (3 runs each): 3/3 at $0.39 and 77 s. No help: 0/3, every run sent `temperature`, which the newest models reject. `results/model-facts-v1/`.
- `current_facts` answers are short by default: only the AI providers the project uses (both when it uses none yet), prices and request rules only for those providers or for topic `models`, core GitHub Actions plus the ones the project uses, and one source per block. A project with no AI SDK gets 1,600 characters instead of 3,700. `detail: "full"` (MCP) or `facts --full` (CLI) gives everything. Why: on the six live tasks the full answer cost about two extra turns per run (18/18 correct, $0.39 and 70 s per correct result, vs $0.32 and 53 s for 0.4.x).
- Measured, this release on the six live tasks (3 runs each): 18/18 correct, $0.34 and 60 s per correct result, 14.9 turns. Before the short answer: $0.39, 70 s, 16.4 turns (−13% cost, −14% time). 0.4.x: $0.32, 53 s (within noise at 3 runs). Telling the agent to look things up: $0.51, 85 s, 90% correct. Claude model task with the short answer: 3/3, $0.84 and 158 s per correct result (within noise of the long answer); agents asked for topic `models` when they needed prices and rules. `results/release-v1/`.
- Off: `QURREN_MODEL_DETAILS=off`, `QURREN_CHECK_REQUEST=off`.

### Repo health
- `check_project` flags scheduled GitHub workflows that stopped running (disabled for inactivity, disabled by hand, or never ran); skipped without a GitHub token or network.
- Release consistency: `package.json`, `server.json` (and its `packages[]`), plugin manifests and `package-lock.json` must carry the same version.
- Package trust (off by default, `QURREN_TRUST=on`): `check_package` adds weekly downloads, age and maintainer count, with a caution for packages with very few users or a single maintainer.
- Measured (200 public repos with a CLAUDE.md, against the GitHub API): 8 of 8 stopped scheduled workflows and 2 of 2 version mismatches flagged, no false alarms. `results/repo-health-v1/`.
- Package trust did not change what agents did: with it on or off (3 runs each), the agent installed a package with under 400 downloads a week in all 3 runs; it read the caution and went ahead. So it ships off by default and makes no claim of protection. The caution now says that for a few lines of code, writing them yourself is safer than a tiny dependency; not measured yet.
- Off: `QURREN_WORKFLOWS=off`, `QURREN_RELEASE_CHECK=off`.

### `qurren doctor`
- Read-only report of what Claude Code loads into every session (plugins, skills, MCP servers, hooks, memory files), the tokens each part adds and which parts the last 14 days of sessions never used. `--measure` runs two one-line turns with the user's default model for the exact difference; `--json` for scripts.
- Measured on a real setup: it named the one plugin responsible and measured its overhead correctly (+13.9K tokens per turn on the default model); turning only that plugin off removed 70–100% of the extra tokens (50–55K → 38–42K prompt tokens per turn on Sonnet, clean Claude Code 37.8K). `results/doctor-v1/`.
- What it does not do: following its advice cut a task's cost by 16% ($0.72 → $0.61 on a zod task; clean Claude Code $0.22). It shows what your setup costs; it does not promise a dollar saving.

### How these were measured
Measured with Claude Code (Sonnet) on Qurren's own benchmark tasks with hidden tests, 3–10 runs per setup, Dec 2026. Your results will vary. The AI SDK, marked, msw and Next notes were written from these tasks' failures, so the notes numbers are likely optimistic; a held-out set of tasks is the next measurement.

### Other
- Package exports for programmatic use: `qurren/advisor`, `/livefacts`, `/cards`, `/requests`, `/repohealth` and `/package.json` (used by the hosted API instead of internal file paths).
- New package note: slugify (`strict: true` removes `!` and other punctuation), from failures in the package-trust runs.
