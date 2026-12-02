# 0.7.0 model-facts measurement (model-facts bb8a3de; 2 Dec)

Claude Code, `--model sonnet`, hidden fake API that enforces documented rules.

| task / setup | runs | correct | $ per correct | s per correct |
|---|---|---|---|---|
| model-thinking (Claude), no help (results/idea-ranking) | 5 | 4/5 | $2.11 | 274 |
| model-thinking, OneShot 0.5.2 names only (results/idea-ranking) | 3 | 3/3 | $1.85 | 257 |
| model-thinking, 0.7.0 details only (`ONESHOT_CHECK_REQUEST=off`) | 5 | 5/5 | $1.16 | 220 |
| model-thinking, 0.7.0 full (check_request) | 5 | 5/5 | **$0.75** | **130** |
| model-openai (gpt-6.2-sol), no help | 3 | 0/3 (all sent `temperature`) | – ($0.69/run) | – |
| model-openai, 0.7.0 full | 3 | 3/3 | **$0.39** | **77** |

check_request was called in every full run (about 3 calls on the Claude task); web lookups halved (4 → 2 per run) vs details only. Agents still look for an API key (several denied commands per run), which is most of the remaining cost.
`invalid-disk-full/`: two OpenAI runs broken by a full disk at 17:09 (not counted; re-run).
