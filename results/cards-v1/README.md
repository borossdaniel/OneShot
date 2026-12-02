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
