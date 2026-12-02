# OneShot: which idea to build next (measured 2 Dec 2026)

**All agent numbers: Claude Code 2.1.216, headless (`claude -p`), `--model sonnet`** (resolves to `claude-sonnet-5` in this build). Runs were one at a time, each in a fresh empty folder, with a hidden test after the run and no AI grading. Codex and Cursor were not run (not installed on this Mac), so nothing here says how they behave. "$" is the agent cost Claude Code reports for each run (the API-equivalent price); the runs themselves went through Daniel's Max subscription.

**Headline metric: cost per correct result** = the agent cost of *all* runs in a setup ÷ the number of correct runs. A cheap run that fails counts against its setup. Time per correct result is computed the same way.

**Sample size:** 3 runs per setup per task (5 for the close idea-3 comparison), 52 new runs in total (all counted below), plus 463 earlier runs re-analysed at no cost. With 3 runs, differences under about 30% are noise; the report says so where it matters.

## Verdict

1. **Build first: API cards** (idea 1, breaking-change notes, extended). The notes OneShot already ships for 31 packages are what make OneShot pay off on hard packages. On the three breaking-change tasks pooled, the shipped notes give 9/9 correct at **$0.83 per correct result and 146 s**. The same OneShot with notes switched off gives 8/9 at **$1.09 and 204 s**, which is worse than no help at all (8/9, $0.88, 184 s). Nearly a third of all agent tool calls (29.4%) are reads inside `node_modules` to re-learn an API or build a test double. A card that also says *how to test the code without an API key* targets that directly.
2. **Build second: model facts plus a request check** (idea 3, plus a bottleneck found in the transcripts). Prices, limits and "this parameter now returns 400" in `current_facts` cut cost per correct result on the model task by 37% ($2.11 → $1.33) but did *not* make it more accurate (3/5 vs 4/5): one run deliberately overrode OneShot's correct facts because it couldn't verify them, and one hung. Facts the agent can't check aren't enough. In all 13 runs of this task the agent wanted a real API key to check its request; 8 ran commands to look for one (`env | grep`, `source ~/.zshrc`, `~/.config/anthropic`); and agents re-fetched docs to double-check OneShot's facts (2 of 5 runs with the details still made 7 lookups each). A `check_request` tool (validate a request body against the target model's current rules offline, no key) answers both. No existing tool does this.
3. **Don't build:** a cost/loop guard (no cost-per-correct gain in any cap setting) or a separate "said done but wasn't" check (what's left after OneShot is 0.6% of runs, and the one false "done" in this batch is caught by idea 1).

## Ranking

Ranked by measured value per unit of effort, adjusted for portfolio fit. A big problem with a good known fix ranks lower unless it makes OneShot as a whole stronger.

| # | Idea | Measured (Claude Code, Sonnet) | Existing solutions (and how well) | Portfolio fit | Call |
|---|---|---|---|---|---|
| 1 | **API cards** (breaking-change notes per major + "how to test without a key") | Pooled 3 tasks: 9/9, **$0.83/correct, 146 s** vs notes off 8/9, $1.09, 204 s (−24% cost, −28% time) and vs no help 8/9, $0.88, 184 s. msw alone: $0.30 vs $0.79 vs $0.59. 29.4% of all tool calls are `node_modules` reads. | Context7, Docs MCP Server, Ref, DeepWiki, Docfork: docs retrieval on request. They need the agent to ask, return large pages and don't target the mistakes agents actually make. Claude Code's `claude-api` skill covers only Anthropic's SDK. | **Core.** Already inside `check_package`; without it OneShot costs *more* than no help on these tasks. Data comes from OneShot's own runs (a moat). | **Build first** |
| 2 | **Model facts + `check_request`** (prices, limits, parameter rules; offline request validation) | Model task: facts only (names, shipped) $1.85/correct; + model details **$1.33/correct, 3/5** vs no help $2.11, 4/5 (5 runs each). Cheaper, not more accurate: 1 run overrode the correct facts, 1 hung. 13/13 runs wanted a real API key (8 ran commands to find one). | `claude-api` skill (Claude Code only, Anthropic only, ~20K+ tokens when loaded; it was requested in every run here). LiteLLM price map / models.dev / llm-prices: prices and limits as JSON, no parameter rules, no validation. No offline request validator found. | **Strong.** "Today's values" extended to what the call must look like; natural paid-API product for agent platforms. | **Build second** |
| 3 | **Scheduled workflows that silently stopped** (from the parent session) | Field: 36 of 200 CLAUDE.md repos have scheduled workflows; **6 (17%) have one that does not run** (auto-disabled for inactivity or active but never ran), 3 of them security scans (CodeQL, audit). | GitHub emails the owner before disabling; nothing in a project check or PR check. actionlint doesn't look at state. | Good: `check_project` and the GitHub Action already read workflows; needs the GitHub API, so it suits the paid API. | Cheap add-on, later |
| 4 | **Setup advisor** (idea 6) | Same `zod` task: clean setup $0.22, 37 s; Daniel's full setup $0.72, 61 s (3.2×, both 3/3). Always-on context 37.8K → 49–55K tokens (one cold start 72.5K): 73 tools, 60 skills, 12 MCP servers incl. connected Gmail, 5 SessionStart hooks. | Claude Code's `/context`, deferred MCP tool loading (already keeps MCP small: +1–6K), disabling plugins by hand. | Free CLI feature (`oneshot doctor`), good for adoption, little paid-API value. Part of the measured cost is OneShot's own plugin. | Free tier, later |
| 5 | **Package trust** (idea 2, reframed from "invented packages") | 0 non-existent packages installed (0 of 40 names in 403 earlier projects; 0 in 6 niche-package runs). But 1 of 6 runs guessed 2 names that don't exist (`verify-bsn`, an April 2026 unpublished name), and **6 of 6 runs depend on a package with under 400 weekly downloads**, one with **3–4/week, installed under OneShot** (which only said "exists"). No cost or correctness effect. | Socket, Snyk, npq, Phylum: mature supply-chain scanners; slopsquatting checks in a few CLIs. | Cheap: add weekly downloads, age and maintainer count to `check_package` output (no extra always-on tokens). Crowded as a product. | Small add-on |
| 6 | **Release consistency** (from the parent session) | Field: 2 of 4 repos with an MCP `server.json` disagree with package.json. OneShot's own local checkout today: package.json 0.4.4, server.json 0.5.2. Small sample. | changesets, release-please, semantic-release (solve it when adopted). | One rule in `check_project`; niche. | Small add-on |
| 7 | **Error translator** (from the parent session) | 8.1% of all tool calls were denied; agents invent wrong causes (e.g. "the harness blocks any command that mentions the key name") and retry; 6 of 52 runs repeated an identical failing command. Mostly caused by this harness's allow-list. | None specific. | Weak: varies per agent and sandbox; hard to measure outside a harness. | Not now |
| 8 | **Install friction across agents** (from the parent session) | Daniel's own OneShot plugin tools were denied 4 times in the full-setup runs (not on the allow-list); `Skill` denied 16 times. | `npx add-mcp` (Neon) installs an MCP server into ~20 agents in one command. | Growth, not product: point the docs at add-mcp instead of building a setup command. | Use add-mcp |
| 9 | **"Said done but wasn't"** (idea 5) | No help: 37% of finished runs failed the hidden test (93/253), but 91 of those were outdated versions or facts, which OneShot already fixes (0/60). Other causes: 3 of 463 runs (0.6%). 84 of 102 false "done" messages claimed it was verified. In this batch, 1 false done, caused by a silent API rename and avoided by a note. | Stop hooks (e.g. nuhuh), the project's own tests. | Covered by OneShot + idea 1. | Don't build separately |
| 10 | **Cost / loop guard** (idea 4) | Simulated hard caps on 463 runs: never better cost per correct result ($0.463 no cap; $0.461 at $1; $0.499 at $0.50, losing 52 correct runs). Runs over 2× their task median: 0.7% of spend. Cost is per *package*, not runaway loops (ai-sdk averages $1.28/run, 4× the median task). 1 hang in 52 new runs, 0 in 463 old. | `--max-budget-usd`, gateway budgets (LiteLLM, Vercel AI Gateway). | Weak; the real cost driver is handled by idea 1. | Don't build |

## What was measured, per idea

All tables: Claude Code, `--model sonnet`. "none" = no help; "oneshot" = OneShot 0.5.2 as shipped (MCP tools, Stop hook, one CLAUDE.md line); "oneshot-nonotes" = the same with its per-package notes switched off; "oneshot-models" = the same plus a 160-token block of model details in `current_facts`; "usersetup" = Daniel's own Claude Code setup (plugins, skills, hooks, MCP servers).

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

(✗ = failed the hidden test; * = run killed at the 15-minute timeout, cost estimated from its transcript.)

### Idea 1: breaking-change notes (existing tasks `ai-sdk`, `marked`, `msw`)

- **msw** shows the mechanism. MSW 3 renamed `onUnhandledRequest` to `onUnhandledFrame` and *silently ignores* the old name. Without notes, 2 of 3 runs wrote the old name; one passed only because it added a catch-all handler, the other let requests go to the real network and still said it was done. With the shipped note (two lines), all 3 runs were right first time at $0.30 and 55 s per correct result.
- **ai-sdk**: notes cut cost 20% and time 26% against notes off. Even with notes, runs make 16–25 reads inside `node_modules`, mostly of the provider spec (`LanguageModelV4`), to build a fake model so they can test without an API key. The SDK ships a ready one (`MockLanguageModelV4` in `ai/test`, described in `node_modules/ai/docs/.../55-testing.mdx`). One more card line, "to test without a key, use …", targets the rest of the cost. This is the extension proposed in "Build first", not yet measured.
- **marked**: no gain (with notes $1.02, notes off $0.92, no help $0.68; no-help runs ranged $0.46–1.01, so this is within noise). The note covers the renderer signature change, but agents still search for how to render inline tokens (`this.parser.parseInline`). The card needs the working pattern, not only what changed.
- No help installed `ai@4.3.19` (three majors old) in 1 of 3 runs. On 26 Nov this agent mostly got ai@7, so model updates move this around.
- **OneShot's own overhead is 4–5 tool calls per run** (load the deferred tools, `check_package`, `check_project`), roughly $0.15–0.25. On `marked` that overhead is visible. Without notes it isn't paid back on these tasks.

### Idea 3: model facts beyond the name (new task `model-thinking`)

Prompt a developer would type: newest Claude Sonnet, "extended thinking with a budget of about 8,000 tokens", temperature 0.2, plus a cost estimate at list price. The hidden test is a local fake of the Messages API that enforces the documented rules for `claude-sonnet-5-5` (checked against the Claude API skill, 3 Nov 2026): `budget_tokens` and non-default `temperature` return 400, as on the real API. Prices are $2/$10 per million tokens.

- No help: 4/5 correct (one run used `claude-sonnet-5`, the previous Sonnet), $2.11 per correct result, 274 s. OneShot with names only: 3/3, $1.85, 257 s. Almost all of that cost is 5–9 web fetches of Anthropic's docs per run.
- With the 160-token model details: 3/5 correct, **$1.33 per correct result** (−37% vs no help, −28% vs names only), fewer web lookups (median 6 → 0: three of the five runs fetched nothing; the one that trusted the facts outright was the cheapest run of the task, $0.67). It isn't more accurate, and time per correct result is worse (564 s) because of one hang. In the other failure the agent read the facts and wrote, in its final message, that it **overrode** them: the claim was "unusual, hard-to-verify" and "directly contradicts long-standing, universal LLM API conventions and your explicit request", so with no API key to test it, it "went with the standard documented shape". That code returns 400 on its first real call.
- Why the details don't remove the lookups entirely: the facts contradict the developer's explicit request (budget 8000, temperature 0.2), and the agent then verifies them. One run said it would check "rather than relying solely on the tool's claim, since it directly contradicts the user's explicit request". That run hung for 15 minutes (killed at the timeout); another overrode the facts outright (above). Facts that let the agent *prove* the point cheaply (a `check_request` call returning the exact 400 the API would give) are the fix to test next.
- In every run, the agent's first move was Claude Code's bundled `claude-api` skill (denied by the benchmark's allow-list, `Skill` isn't on it). In normal interactive Claude Code that skill would supply the Claude facts. So for *Claude Code + Claude models* the gap is partly closed already; the value is in other agents and other providers.

### Idea 2: invented packages (new task `niche-packages`, plus every project already saved)

- Four helpers "from well-known npm packages" (IBAN, Dutch BSN, slug, duration). 6/6 correct, OneShot slightly cheaper ($0.64 vs $0.71) and faster (113 s vs 184 s).
- No run installed a package that doesn't exist. One no-help run *probed* two that don't (`verify-bsn`, and a name unpublished in April 2026, which anyone can now register). Its `npm view` caught both. That's exactly where slopsquatting would bite if the names were registered.
- The real finding is trust, not existence. All 6 runs depend on a BSN package with under 400 weekly downloads and one maintainer: `elfproef` (~300/week, 4 runs), `bsn-js` (~380, 1 run), `validate-bsn` (3–4/week, 1 run, picked while OneShot was installed). Two runs also tried `bsn` (9/week) first. `check_package` only said each package exists and gave its version.
- Earlier runs: 0 of 40 distinct dependencies in 403 saved projects are missing, new (<180 days) or tiny (<1,000 weekly downloads). Those tasks name their package, so they don't test this.

### Idea 4: cost and loop guard (463 earlier runs, simulated)

| hard cap per run | correct | total cost | cost / correct |
|---|---|---|---|
| none | 361 | $167.08 | $0.463 |
| $1.50 | 358 | $166.01 | $0.464 |
| $1.00 | 356 | $164.14 | $0.461 |
| $0.75 | 349 | $162.14 | $0.465 |
| $0.50 | 309 | $154.31 | $0.499 |

Expensive runs are expensive *tasks* (ai-sdk $1.28, marked $0.71, next $0.64 vs a median task of $0.31). Only 2 runs cost more than twice their task's median (0.7% of spend), and 8 of the 11 runs over 30 turns were correct. A guard would mostly kill runs that were going to succeed.

### Idea 5: said done but wasn't (463 earlier runs + this batch)

| setup (earlier runs) | finished runs that failed the hidden test |
|---|---|
| no help | 93/253 (37%): 56 outdated facts, 35 outdated majors, 2 behaviour |
| "use the newest" line | 8/75 (11%), all outdated facts |
| OneShot | 0/60 |

84 of the 102 false "done" messages say the code was verified or works. Without OneShot this is a big problem, but OneShot already solves the version part. Behaviour bugs are 3 of 463 runs. In this batch: 1 false done in 52 runs (msw, silent rename), prevented by the shipped note.

### Idea 6: setup advisor

| always-on context, one "Reply OK" turn, empty folder | total prompt tokens |
|---|---|
| clean (benchmark setting) | 37,843 |
| Daniel's settings, plugins, skills, hooks, no MCP | 49,086–49,089 |
| Daniel's full setup | 50,075–54,956 (72,529 on one cold start) |

On the `zod` task the full setup cost 3.2× ($0.72 vs $0.22) and took 15 turns instead of 9, with the same 3/3 correct. About $0.18 of the $0.50 difference is the larger context; the rest is extra turns from installed plugins and hooks (including OneShot's own). The Vercel plugin's SessionStart hooks alone inject about 13,000 characters (~3,400 tokens) of product notes into every session, including this one-file Zod task. Connected claude.ai connectors such as Gmail were loaded into an unattended coding run, which is worth flagging in its own right.

### Extra candidates from the parent session

- **Scheduled workflows** (field scan of 200 public repos with a CLAUDE.md, 2 Dec): 94 scheduled workflows in 36 repos; 13 switched off (7 by GitHub for inactivity, 6 by hand) and 2 active but never run. 6 of 36 repos (17%) have a schedule that silently doesn't run, including CodeQL and dependency-audit jobs.
- **Version drift:** 2 of 4 repos with MCP manifests have `server.json` ≠ package.json (`1.1.3` vs `0.1.0`, `6.3.0` vs `6.1.1`). The npm-vs-repo comparison (4 of 10 differ) is unreliable because of unrelated packages with the same name. OneShot itself: main is consistent (0.5.2 everywhere, matches npm); the local checkout `~/Developer/firstshot` currently has package.json 0.4.4 next to server.json 0.5.2.
- **Misleading errors:** the clearest case in the transcripts is permission denials explained wrongly by the agent. Real-world `E404`-on-expired-login cases don't appear in these runs (no publishing tasks), so this is unmeasured.
- **Install friction:** see rank 8.

## Other recurring errors and bottlenecks found in the transcripts

From the 52 new full transcripts (1,330 tool calls):

1. **Re-learning installed APIs: 29.4% of all tool calls are reads inside `node_modules`.** It's the largest single sink and the main cost driver on ai-sdk and marked. **Fix:** API cards (Build first).
2. **Verifying without credentials.** Agents want to run their code for real. 13/13 model-task runs dealt with the missing key; 8 ran commands to look for it; one sent a dummy key to the live API to tell a 400 from a 401. On ai-sdk, building a fake model is most of the remaining cost. This is a cost problem *and* a secret-exposure risk. **Fix:** a "test it without a key" line in each card, and `check_request` for LLM APIs.
3. **Distrust of tool facts.** When OneShot's facts contradict the user's request, agents re-fetch the docs (5–9 fetches). **Fix:** give each fact its source URL and date, and something checkable (the exact error the API returns), so one fetch or one `check_request` call settles it.
4. **OneShot's own overhead: 4–5 tool calls per run** (ToolSearch to load the deferred tools, `check_package`, `check_project`). **Fix:** deliver the card from a PostToolUse hook when the agent runs `npm install <pkg>` (zero extra agent turns), and leave the final check to the Stop hook that already exists.
5. **Hunting for tools that aren't there.** Agents looked for the `claude-api` skill across the filesystem (`Glob /Users/*/.claude/plugins/**`, two 20-second ripgrep timeouts) before the one run that hung.
6. **Denied commands, wrongly explained.** 8.1% of tool calls were denied in this harness (mostly `rm` of temp test files, `cd` and `Skill`). Agents guess wrong reasons and retry. That's specific to sandboxed agents (Codex's sandbox, Claude Code's don't-ask mode), so the impact on normal use is unknown.

## Build first

### 1. API cards (inside `check_package`, delivered by a hook at install time)

- **What:** per package and major, 2–5 lines. (a) What changed in a way agents get wrong, silent ones first (msw `onUnhandledFrame`). (b) The working pattern for the common task (marked: `this.parser.parseInline(tokens)`). (c) How to test without credentials (ai: `MockLanguageModelV4` from `ai/test`). Built from OneShot's own benchmark failures, so each line exists because a run failed or wasted money on it.
- **How it fits:** no new MCP tool. `check_package` already returns notes. Add a `PostToolUse` hook on `npm install|add|i` that prints the card for each installed package with a card, so the agent gets it without a tool call. Always-on context stays the same (the hook output arrives only when a package with a card is installed, ~50–100 tokens each).
- **Next measurement:** the same 3 tasks plus 3 new ones (Next.js 16, Tailwind 4, Express 5), card vs current notes, 3 runs each (~40 runs). Ship if cost per correct result drops on at least 4 of 6 and no task gets less accurate.
- **Paid API:** `GET /cards/{package}@{major}` at **$0.002 per call** (first 100 free). A coding run uses 1–3 calls, under 1 cent. Here it saved $0.29 per correct result on msw against no help, and $0.26 pooled against notes off, so the price is under 5% of the measured saving. Agent platforms (Cursor-style IDEs, Devin-style agents, CI bots) are the buyers, since they pay the agent tokens.

### 2. Model facts + `check_request` (inside `current_facts`, plus one new tool)

- **What:** `current_facts topic=models` adds, per current model, price in/out, context, max output, and the parameter rules that 400 (`budget_tokens`, `temperature`, forced `tool_choice`), with source URL and date (160 tokens for the three Claude models). New tool `check_request {provider, body}` returns either "accepted" or the exact error the API would return, plus the estimated cost of the call, all offline and without a key.
- **How it fits:** this is a fourth MCP tool, so it needs a decision. Alternative inside the existing 3: `check_project` could scan the project's request bodies statically. The always-on cost is one tool description (~60 tokens), within the 200-token budget.
- **Next measurement:** model task with `check_request` vs details only vs none, 5 runs each, plus an OpenAI variant (GPT-6.2 parameters) where Claude Code has no bundled skill.
- **Paid API:** `POST /check-request` at **$0.005 per call**. Platforms that generate LLM-calling code (AI app builders) would call it on every generated request. Prices, limits and rules also sell as a data feed (`GET /models`, monthly plan), which LiteLLM and models.dev only partly cover (no parameter rules).

## Method, caveats, raw data

- **Harness:** `bin/oneshot.js run` on branch `idea-ranking`. Changes on this branch: full stream-json transcripts (`events.jsonl`) saved per run; `--variant` (`oneshot-nonotes`, `oneshot-models`, `usersetup`); `ONESHOT_NOTES=off` and `ONESHOT_MODEL_DETAILS=on` switches; benchmark runs never log or share OneShot usage events (`ONESHOT_SHARE=off`, `ONESHOT_LOG=off`, throwaway `ONESHOT_HOME`). Normal behaviour of the CLI, MCP server and hook is unchanged; tests pass.
- **New tasks:** `tasks-ideas/model-thinking` and `tasks-ideas/niche-packages`, each with a hidden check and reference solutions verified by `verify-tasks` (5/5 behave as expected). Idea 1 used the existing `tasks/ai-sdk`, `tasks/marked`, `tasks/msw`.
- **Allow-list caveat:** the harness lets the agent use only Read/Write/Edit/Glob/Grep/WebFetch/WebSearch and `npm`, `npx`, `node`, `ls`, `cat`, `mkdir`, `pwd`, `curl` in Bash (`--permission-mode dontAsk`). `Skill`, `rm`, `cd`, `env` and others are denied. That's the same setup as the published OneShot numbers, but it inflates the denial and key-hunting counts compared with interactive use.
- **Outage:** around 13:00 CET a network outage stopped 14 trials from starting and cut one run off mid-response. That run is kept in `raw-invalid/`; all missing trials were re-run. Totals don't include it.
- **One timeout** (model task, model details, trial 3) reports no cost; its cost is estimated from the tokens in its transcript (marked * in the table).
- **Usage:** the 5-hour window went from 21% to a peak of 54% before its 14:19 reset; weekly from 13% to 18%.
- **Raw data:** `raw/<task>__claude-<model>-<variant>__t<n>/` (result.json, events.jsonl, final message, the files the agent wrote); `raw/setup-overhead.tsv`; `raw/field-checks.json` + `raw/field-repos.txt`; `raw/existing-runs-analysis.txt`; `raw/package-existence.txt` (earlier runs) and `raw/package-existence-new-runs.txt`; `raw/summary.md` (tables). Scripts in `analysis/`: `summarize.mjs` (tables), `mine-transcripts.mjs`, `existing-runs.mjs`, `package-existence.mjs`, `field-checks.mjs`, `setup-overhead.sh`.
