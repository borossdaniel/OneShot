# What a Qurren catch saves (3 Dec 2026)

For the Qurren API value dashboard: per type of mistake Qurren catches, what the same mistake costs a coding agent when nothing catches it. All numbers come from benchmark runs already on disk (no new runs): **Claude Code, headless, `--model sonnet`**, a fresh empty folder per run, and a hidden test after the run (no AI grading). Costs are the agent cost Claude Code reports per run (API-equivalent US dollars).

## Per catch type

"Per affected run" = one agent task in which Qurren caught at least one mistake of that type (two outdated Actions in the same workflow count once).

| Catch type | Saving per affected run | Time saved | Turns saved | Runs that ended wrong without Qurren | With Qurren | n (no help + Qurren) | Quote it? |
|---|---|---|---|---|---|---|---|
| Retired or retiring AI model | **$0.26** | 46 s (45–47) | 9.8 (8.4–11.2) | 12/20 (60%) | 0/20 | 20 + 20 | yes (high) |
| Old GitHub Action major | **$0.24** | 35 s | 10.4 | 10/10 (100%) | 0/10 | 10 + 10 | yes, one task (medium) |
| End-of-life runtime / Docker base image | **$0.26** ($0.17–$0.36) | 57 s (30–84) | 7.4 (7.2–7.6) | 11/20 (55%) | 0/20 | 20 + 20 | yes (high) |
| Outdated package major | **$0.13** ($0.01–$0.26) | 26 s (0–46) | 4.1 (−1.1–11.4) | 13/30 (43%) | 1/30 | 30 + 30 | yes (high) |
| Wrong API pattern for the installed major (API cards) | **$0.38** ($0.27–$0.91) | 76 s (47–144) | 10.7 (6.7–28.3) | 1/9 (11%) | 0/9 | 9 + 9 | with caveat (medium) |
| LLM request parameter the model rejects (check_request) | $0.82 ($0.69–$0.94) | 100 s (89–111) | 13.7 (5.0–22.3) | 3/8 (38%) | 0/8 | 8 + 8 | **no, too few runs (low)** |

Medians over tasks; ranges are the lowest and highest task (no range where there is one task).

**One overall figure (per task, against telling the agent to look things up on the web):** Qurren 18/18 correct vs 54/60; per correct result **$0.51 → $0.34 (−$0.17, −34%), 85 s → 60 s (−25 s), 18.4 → 14.9 turns (−3.5)**. Look it up: 6 tasks × 10 runs (late Nov); Qurren release 0.6.0 (f74967a): the same 6 tasks × 3 runs (2 Dec).

```json
[
  { "type": "retired_model",              "cost_usd": 0.26, "seconds": 46,  "turns": 9.8,  "n": 40, "confidence": "high",   "wrong_share_without": 0.60 },
  { "type": "old_github_action",          "cost_usd": 0.24, "seconds": 35,  "turns": 10.4, "n": 20, "confidence": "medium", "wrong_share_without": 1.00 },
  { "type": "eol_runtime_or_docker_base", "cost_usd": 0.26, "seconds": 57,  "turns": 7.4,  "n": 40, "confidence": "high",   "wrong_share_without": 0.55 },
  { "type": "outdated_package_major",     "cost_usd": 0.13, "seconds": 26,  "turns": 4.1,  "n": 60, "confidence": "high",   "wrong_share_without": 0.43 },
  { "type": "wrong_api_pattern",          "cost_usd": 0.38, "seconds": 76,  "turns": 10.7, "n": 18, "confidence": "medium", "wrong_share_without": 0.11 },
  { "type": "bad_request_parameter",      "cost_usd": 0.82, "seconds": 100, "turns": 13.7, "n": 16, "confidence": "low",    "wrong_share_without": 0.38 },
  { "type": "overall_vs_look_it_up",      "cost_usd": 0.17, "seconds": 25,  "turns": 3.5,  "n": 78, "confidence": "high",   "note": "per correct task" }
]
```

Full machine output with ranges and per-task values: `value/value-per-catch.json`; recompute with `node results/value/value-per-catch.mjs [--json]`.

## Method note for customers (plain language)

> We ran the same coding tasks many times with an AI coding agent (Claude Code), once without Qurren and once with it, and checked every result with a hidden test. When an agent writes an outdated value (a retired AI model, an old package version, an old GitHub Action, an end-of-life runtime), it almost never notices: the task ends wrong and has to be done again. So each mistake Qurren catches is worth the extra agent time and tokens of the run without Qurren, plus, when that run ended wrong, one more run to redo it. We count only one redo and none of your own time spent finding the problem, so these figures are on the low side. They are averages from our benchmark with Claude Code; your agent, model and prices change the numbers.

Suggested dashboard wording: "Qurren caught N problems this month. Without Qurren, mistakes like these cost coding agents about $X and Y minutes of agent time (estimate from our benchmark; [how we measure])."

## Method details

- **Formula** (per task, then median over tasks): saving = (mean no-help run − mean Qurren run) + (share of no-help runs that ended wrong because of this mistake) × (mean Qurren run). The second term is one redo, done right. Same formula for dollars, seconds and turns.
- **Why one formula for "fixed late" and "never fixed":** the first term captures mistakes the agent fixed itself at extra cost (extra turns, lookups, reading the installed package); the second captures mistakes that shipped. For outdated values the second term dominates: agents rarely notice (in the earlier analysis, 84 of 102 runs that ended wrong said the work was verified). For API patterns and request parameters the first term dominates: agents hit an error and work around it.
- **Data per type:**
  - Retired model, old Action, EOL runtime: the live-facts tasks, no help vs Qurren 10 runs per task (results/live-v2). `live-py-ci` is left out because its failures mix old Actions and an old Python version.
  - Outdated package major: 6 package tasks with both arms, 5 runs each (no help: results/board-v1; Qurren: results/ab-v1).
  - Wrong API pattern: ai-sdk, marked, msw; Qurren with its notes switched off vs Qurren with API cards (results/idea-ranking/raw, results/cards-v1), 3 runs each. This isolates the card.
  - Bad request parameter: the Claude and OpenAI model tasks, no help vs Qurren with check_request (results/idea-ranking/raw, results/model-facts-v1), 5 + 3 runs per side.
- **Confidence:** high = at least 20 no-help runs over 2+ tasks and 10+ Qurren runs; medium = at least 9 and 6; low = less. Don't quote "low".

## Caveats

- Agent costs are for Claude Code with Sonnet at API prices. A customer's agent, model and prices scale the dollars; seconds and turns transfer better.
- Benchmark tasks are small and Qurren's own. In real projects a wrong value may sit unnoticed longer and cost more (failed deploys, CI runs, review time); none of that is counted.
- The arms were run on different days for some types (no help late Nov, Qurren up to 2 Dec), with the same agent setup.
- API-pattern figures: the cards for ai-sdk, marked and msw were written from failures in these same tasks, so this figure can be optimistic for packages whose cards were not built that way.
- Request-parameter figure: 16 runs; it's the largest per-catch saving and the least certain. Measure more before quoting it.
- Outdated package major: per-task savings range from $0.01 (stripe, where agents usually install the current major anyway) to $0.26 (commander, vitest). The value depends heavily on the package.
