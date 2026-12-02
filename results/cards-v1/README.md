# Cards measurement (OneShot 0.6.0 `trust-and-cards` vs 0.5.3)

Question: do API cards (and sources/dates on facts) make OneShot cheaper per correct result than the 0.5.3 notes?
Ship rule (set before measuring): cost per correct result lower on at least 4 of 6 tasks, and no task less accurate.

- Agent: Claude Code 2.1.216, headless, `--model sonnet` (= claude-sonnet-5), one run at a time, fresh empty folder, hidden test, no AI grading.
- Add-on under test installed with its own `init` from a worktree of its branch (`bin/oneshot.js run … --variant oneshot --addon <checkout>`); the harness is the same for both sides.
- Tasks: `tasks/ai-sdk`, `tasks/marked`, `tasks/msw`, `tasks-ideas/next16` (new: Next.js 16 proxy + async route params, checked without a build; `next build/dev/start` are blocked for the agent and a watchdog was running), `tasks/tailwind` (Tailwind 4), `tasks/express` (Express 5).
- `baseline-0.5.3/`: 3 runs per task. The ai-sdk, marked and msw runs are copies of the 0.5.2 "oneshot" runs from `results/idea-ranking/raw` (0.5.2 → 0.5.3 only added the `setup` command; notes, MCP tools, hooks and init are identical). next16, tailwind and express were run with 0.5.3 (commit 29f43402) on 2 Dec.
- `baseline-0.5.3.md`: baseline table. Baseline: 18/18 correct, $0.64 per correct result, 115 s per correct result (pooled).
- `candidate-<version>-<commit>/`: filled when the branch is measured (`batches/batchF.sh`).
- `compare.mjs`: prints the per-task table and applies the ship rule.

Caveat: 3 runs per side per task. Per-task differences under about 30% are within noise (same-setup runs varied up to 2× today), so the ship rule can flip on noise for close tasks; the pooled row is the more reliable number.

## Result: 0.6.0 (trust-and-cards a4752a5, calm card wording) — SHIP by the agreed rule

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

- **Pooled: 18/18 correct on both sides; $0.46 vs $0.64 per correct result (−28%), 94 s vs 115 s (−18%).** Cheaper on 4 of 6 tasks, none less accurate.
- Big wins where agents had to re-learn an API: ai-sdk −53% cost / −44% time, marked −46% / −40%. These two cards were written from failures in these same tasks, so they show the mechanism works, not yet that cards generalise (see below).
- msw got more expensive (+27%): the card's surprising claim (renamed option) is still verified by the agent, now locally (1–5 `node_modules` reads) instead of on the web.
- next16, tailwind, express: within noise (−9% to +4%).

### First card wording (498e8ee, 11 runs, stopped early)
| task | baseline correct | candidate correct | baseline $/correct | candidate $/correct | change | baseline s/correct | candidate s/correct |
|---|---|---|---|---|---|---|---|
| ai-sdk | 3/3 | 3/3 | $1.17 | $0.36 | -69% | 183 | 65 |
| marked | 3/3 | 3/3 | $1.02 | $0.47 | -54% | 201 | 99 |
| msw | 3/3 | 3/3 | $0.30 | $0.48 | +59% | 55 | 97 |
| next16 | 3/3 | 2/2 | $0.79 | $0.76 | -4% | 159 | 157 |
| tailwind | 3/3 | 0/0 | $0.29 | $∞ | – | 48 | ∞ |
| express | 3/3 | 0/0 | $0.27 | $∞ | – | 44 | ∞ |
| **all 6** | 18/18 | 11/11 | $0.64 | $0.49 | -23% | 115 | 100 |

With the first, assertive wording ("silently ignored…") and a web source on every line, 2 of 3 msw runs suspected the card of being prompt injection ("contradicts what I know about MSW", "rather than injected misinformation") and verified it on the web (5 lookups). The calm rewrite (version first, neutral, source last) brought web lookups down to 0 in the 9 ai-sdk/marked/msw runs (1 lookup in all 18 runs, on next16), and no transcript mentions injection. The first wording was cheaper on ai-sdk ($0.36 vs $0.55); whether the calm wording lost some of that is within noise at 3 runs.

### Caveats
- 3 runs per side per task; per-task differences under ~30% are noise. The pooled row is the reliable number.
- Overfitting: the ai-sdk, marked, msw and next cards cite failures from these exact tasks. Next measurement to make the claim general: 3–4 held-out tasks on packages that have cards but whose cards were not written from that task (different API surface), cards on vs off, 3 runs each.
- The PostToolUse install hook works (tested directly: it prints the card for the agent's exact install command), but Claude Code does not log PostToolUse hook output in stream-json, so the transcripts can't show which path (hook or check_package) delivered the card.
- Next watchdog: during next16 trial 2 (16:20 CET) the watchdog's pattern matched the agent's own command line (which contains the task text) and sent it SIGTERM 6 times; Claude Code continued and the run finished correctly. The transcript shows no next build/dev/start, and no other Next process was running. Log: `batches/next-watchdog.log`.

### msw with a local-proof line (trust-and-cards e9cbb56, 3 runs)
3/3 correct, $0.37 per correct result, 71 s (calm card without the line: $0.38, 80 s; 0.5.3: $0.30, 55 s). Agents still made 1–4 local reads to confirm the rename; the proof line did not change cost. Folder: `candidate-0.6.0-e9cbb56-msw/`.
