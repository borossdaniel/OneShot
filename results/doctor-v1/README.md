# 0.9.0 doctor: does it find the setup cost, and does its advice pay?

Machine: Daniel's Mac (Claude Code 2.1.216). `doctor-report.txt` = `oneshot-agent doctor --measure` (doctor 1b9938d), `doctor-static.json` = `--json --no-usage`.

| measurement | prompt tokens of one "Reply OK" turn |
|---|---|
| clean, Sonnet (benchmark setting; `results/idea-ranking/raw/setup-overhead.tsv`) | 37,843 |
| full setup, Sonnet (same file) | 50,075–54,956 (72,529 once, cold) |
| full setup minus the Vercel plugin, Sonnet (`--settings` override, nothing on disk changed; `setup-overhead-after-advice.tsv`) | 38,431–42,043 |
| doctor `--measure` (Haiku): clean / full | 28,449 / 34,991 (+6,542) |
| doctor static estimate of listed parts | ~3,474 (Vercel plugin ~3,341) |

- doctor names the right culprit: the Vercel plugin (4 SessionStart hooks). Turning it off removes 70–100% of the measured overhead (full 50–55K → 38–42K vs clean 37.8K).
- Its numbers understate the cost for a Sonnet user: `--measure` uses Haiku (+6.5K) while the same setup adds +12–17K on Sonnet; the static estimate (~3.5K) covers about half of the Haiku figure and 20–30% of the Sonnet figure (hook-injected text and connectors are not in the static list). Suggest measuring with the user's default model, or reporting "at least".
- Task cost after following the advice: `runs/` (zod, full setup minus Vercel, 3 runs) vs zod clean $0.22 and full setup $0.72 (`results/idea-ranking`).

## Results

- Task cost after following doctor's advice (zod, setup minus Vercel, 3 runs, `runs/`): 3/3, **$0.61 per correct result** vs full setup $0.72 (−16%) and clean $0.22. Turns 11–15 (full 13–18, clean 8–11). The per-turn token overhead mostly disappears, but most of the extra task cost does not.
- `--measure` after the fix (doctor d8e658f, default model `claude-opus-4-8[1m]` on this Mac): +13,906 tokens per turn (`doctor-measure-d8e658f.txt`), consistent with the independent +12–17K on Sonnet.
