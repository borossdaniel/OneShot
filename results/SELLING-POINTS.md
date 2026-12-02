# OneShot: measured selling points (2 Dec 2026)

Every number below comes from real runs: **Claude Code 2.1.216, headless, `--model sonnet`** (= claude-sonnet-5), one run at a time, a fresh empty folder per run, a hidden test after the run, no AI grading. **In every setup the agent could search the web (WebSearch/WebFetch)**, so "no help" means "a coding agent that can look things up, without OneShot". Costs are the agent cost Claude Code reports per run (API-equivalent dollars). Codex and Cursor were not measured.

**Cost per correct result** = cost of *all* runs in a setup ÷ correct runs (a cheap failed run counts against its setup). **Time per correct result** likewise.

## 1. OneShot overall (the six "today's values" tasks)

Tasks: newest Claude model, newest OpenAI model, GitHub Actions versions, Node Dockerfile, Python CI, Python Dockerfile. No help, "look it up" (one CLAUDE.md line: use the newest versions, check what is current; web allowed) and OneShot 0.4.x: 10 runs per task (late Nov). OneShot final (0.9.0, all features below): 3 runs per task (2 Dec).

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

- **OneShot final: 18 of 18 correct (100%) vs 17 of 60 (28%) with no help** and 54 of 60 (90%) when the agent is told to look things up.
- **Against "look it up": 24% lower cost per correct result ($0.39 vs $0.51) and 18% faster (70 s vs 85 s)**; per run 15% cheaper ($0.39 vs $0.46).
- **Honest regression:** on these simple tasks the final version costs **22% more and takes 32% longer than OneShot 0.4.x** ($0.39 vs $0.32, 70 s vs 53 s; different days, 3 vs 10 runs per task). The extra is ~2 more turns per run (16.4 vs 14.2) and a `current_facts` answer that grew to ~2,500 characters (every model's prices, rules and sources, whatever the task asked). Fix before release: return only the facts for the topic asked, and keep sources short. This is exactly the "features eat the savings" risk.

**Release check (release-0.6.0 f74967a, the version to ship; 6 tasks × 3, 2 Dec): 18/18 correct, $0.34 per correct result, 60 s.** The 0.9.0 regression is mostly fixed (−13% cost, −14% time vs 0.9.0; +6% cost vs 0.4.x, within noise). **Against "look it up": 100% vs 90% correct, −33% cost per correct result ($0.34 vs $0.51), −29% time (60 s vs 85 s).** Model-facts task with the short default answer: 3/3, $0.84 per correct (0.7.0: 5/5, $0.75; within noise). See `release-v1/`.

**Safe to publish:** "OneShot: 60 of 60 correct vs 17 of 60 without it" (late Nov, 6 tasks × 10 runs) and the release line above. Against telling the agent to look things up (release-0.6.0): 100% vs 90% correct, $0.34 vs $0.51 per correct result (−33%), 60 s vs 85 s (−29%); with 0.9.0 it was −24% / −18%; the late-Nov 0.4.x numbers were stronger (−37% cost, −38% time).

## 2. Per feature: what passed and what didn't

| Feature (version) | Verdict | Measured (sample) | Why |
|---|---|---|---|
| **API cards** (0.6.0): per-package notes on what changed, the working pattern and how to test without a key; delivered by `check_package` and an install hook | **PASS** (agreed rule: cheaper per correct result on ≥4 of 6 tasks, none less accurate) | 6 tasks × 3 runs vs 0.5.3: 18/18 vs 18/18 correct; **$0.46 vs $0.64 per correct result (−28%), 94 s vs 115 s (−18%)**. AI SDK −53% cost / −44% time; marked −46% / −40%; next16 −5%, express −9%, tailwind +4% (noise); msw +27% | Agents stop re-learning the API by reading `node_modules` (that was 29% of all agent tool calls). msw costs more because agents still double-check the renamed option locally; a "local proof" line didn't change that (3 runs, $0.37). |
| Card wording | lesson | First, assertive wording: 2 of 3 msw runs treated the card as possible prompt injection and searched the web; calm wording (version first, neutral, source last): 1 web lookup in 18 runs | Facts that contradict the model's memory must read like documentation, not like a warning. |
| **Model facts + `check_request`** (0.7.0): prices, limits and the request settings that are rejected; offline request check, no key | **PASS** | Claude task × 5: no help **4/5, $2.11, 274 s** → details only 5/5, $1.16, 220 s → **with check_request 5/5, $0.75, 130 s** (−64% cost, −53% time vs no help). OpenAI task (gpt-6.2-sol) × 3: no help **0/3** (all sent `temperature`, which the model rejects) → **3/3, $0.39, 77 s** | Agents don't trust facts they can't check; with details only, one earlier run overrode correct facts as "hard to verify". `check_request` lets the agent prove the rule offline; web lookups halved. |
| **Stopped scheduled workflows** (0.8.0, check/Action) | **PASS** (field check) | 200 public repos with a CLAUDE.md: 35 with schedules checked; **8 of 8 affected repos flagged, 0 missed, 0 false alarms** | Deterministic: GitHub API state + run history. Needs a GitHub token. |
| **Release version consistency** (0.8.0) | **PASS** (small sample) | 4 repos with manifests: **2 of 2 mismatches flagged, 0 false alarms**; also flags Daniel's own checkout (package.json 0.4.4 vs server.json 0.5.3) | Deterministic file comparison. |
| **Package trust lines** (0.8.0): downloads, age, maintainers with a caution | **FAIL as a behaviour change** (keep as information) | niche-packages × 3, trust on vs off: the agent installed a <400/week single-maintainer package in **3/3 vs 3/3** runs; correct 1/3 vs 3/3 (both failures were a `slugify` default, unrelated to trust) | The task asked for packages and the caution only says "check it's the package you mean"; the agent decided it was. Don't claim OneShot keeps agents away from risky packages. |
| **doctor** (0.9.0): what your setup loads into every session | **PARTIAL** | Finds the right culprit (Vercel plugin: 4 SessionStart hooks). Turning it off brings a Sonnet turn from 50–55K back to 38–42K tokens (clean 37.8K). `--measure` now uses the default model: +13.9K tokens/turn on this Mac (matches the independent +12–17K). **Task cost after following the advice: $0.72 → $0.61 per correct result (−16%, zod × 3); clean is $0.22** | The per-turn token saving is real, but most of the full setup's extra cost comes from extra turns and per-turn cost that one plugin switch doesn't remove. Claim "see what your setup costs and what to switch off", not a dollar saving. |

## 3. Field data (no agent runs)

- 200 public GitHub repos with a CLAUDE.md (data/field.json, 1 Dec): **66%** have at least one outdated value, **10.5%** name a retired AI model, **50%** use old GitHub Actions majors.
- Scheduled workflows (2 Dec): **6 of 36 repos with schedules (17%)** have one that silently doesn't run (disabled by GitHub for inactivity, or never ran), including CodeQL and dependency-audit jobs. By workflow: **9 of 94 (10%)**. Say "17% of repos with scheduled workflows", not "17% of workflows".

## 4. Caveats to show next to any number

- One line for the website: **"Measured with Claude Code (Sonnet) on OneShot's own benchmark tasks with hidden tests, 3–10 runs per setup, Dec 2026. Your results will vary."**
- Small samples: 3–5 runs per setup per task (10 on the overall tasks). Per-task differences under ~30% are noise; quote pooled numbers.
- Overfitting: the AI SDK, marked, msw and Next cards cite failures from these same tasks; the card wins show the mechanism works, not yet that every card generalises. A held-out task set is the next measurement.
- The model-facts tasks are OneShot's own; their hidden tests enforce documented API rules (Claude rules from Anthropic's docs; OpenAI rules confirmed on developers.openai.com, 2 Dec).
- Only Claude Code was measured; Codex/Cursor numbers would need their own runs.
- "No help" agents could search the web in every task; on the model tasks they did (5–13 lookups per run).

## Raw data

Branch `idea-ranking`: `results/idea-ranking/` (idea ranking, 52 runs), `results/cards-v1/` (0.6.0), `results/model-facts-v1/` (0.7.0), `results/repo-health-v1/` (0.8.0), `results/doctor-v1/` (0.9.0), `results/final-v1/` (final version), `results/live-v2/` (overall, late Nov). Each folder has its scripts; every run has `result.json`, the full transcript (`events.jsonl`) and the files the agent wrote.
