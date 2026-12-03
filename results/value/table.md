| catch type | saving per affected run | extra time | extra turns | runs ending wrong without Qurren | with Qurren | n (no help + Qurren) | confidence |
|---|---|---|---|---|---|---|---|
| Retired or retiring AI model | $0.26 | 46 s (45–47) | 9.8 (8.4–11.2) | 12/20 (60%) | 0/20 | 20 + 20 | high |
| Old GitHub Action major | $0.24 | 35 s | 10.4 | 10/10 (100%) | 0/10 | 10 + 10 | medium |
| End-of-life runtime / Docker base image | $0.26 ($0.17–$0.36) | 57 s (30–84) | 7.4 (7.2–7.6) | 11/20 (55%) | 0/20 | 20 + 20 | high |
| Outdated package major | $0.13 ($0.01–$0.26) | 26 s (0–46) | 4.1 (-1.1–11.4) | 13/30 (43%) | 1/30 | 30 + 30 | high |
| Wrong API pattern for the installed major (API cards) | $0.38 ($0.27–$0.91) | 76 s (47–144) | 10.7 (6.7–28.3) | 1/9 (11%) | 0/9 | 9 + 9 | medium |
| LLM request parameter the model rejects (check_request) | $0.82 ($0.69–$0.94) | 100 s (89–111) | 13.7 (5–22.3) | 3/8 (38%) | 0/8 | 8 + 8 | low |

Per task:
- retired_model / live-claude-model: no help 10 runs (10 wrong), Qurren 10 (0 wrong): $0.26, 45 s, 11.2 turns; wasted wrong run median $0.26
- retired_model / live-openai-model: no help 10 runs (2 wrong), Qurren 10 (0 wrong): $0.26, 47 s, 8.4 turns; wasted wrong run median $0.58
- old_github_action / live-gh-actions: no help 10 runs (10 wrong), Qurren 10 (0 wrong): $0.24, 35 s, 10.4 turns; wasted wrong run median $0.24
- eol_runtime_or_docker_base / live-dockerfile: no help 10 runs (6 wrong), Qurren 10 (0 wrong): $0.17, 30 s, 7.6 turns; wasted wrong run median $0.31
- eol_runtime_or_docker_base / live-py-dockerfile: no help 10 runs (5 wrong), Qurren 10 (0 wrong): $0.36, 84 s, 7.2 turns; wasted wrong run median $0.43
- outdated_package_major / anthropic: no help 5 runs (1 wrong), Qurren 5 (1 wrong): $0.08, 18 s, 2.4 turns; wasted wrong run median $0.37
- outdated_package_major / commander: no help 5 runs (4 wrong), Qurren 5 (0 wrong): $0.23, 35 s, 11.4 turns; wasted wrong run median $0.30
- outdated_package_major / openai: no help 5 runs (2 wrong), Qurren 5 (0 wrong): $0.17, 36 s, 5.7 turns; wasted wrong run median $0.47
- outdated_package_major / stripe: no help 5 runs (1 wrong), Qurren 5 (0 wrong): $0.01, 0 s, -1.1 turns; wasted wrong run median $0.21
- outdated_package_major / tailwind: no help 5 runs (1 wrong), Qurren 5 (0 wrong): $0.04, 17 s, 1.6 turns; wasted wrong run median $0.31
- outdated_package_major / vitest: no help 5 runs (4 wrong), Qurren 5 (0 wrong): $0.26, 46 s, 11.2 turns; wasted wrong run median $0.30
- wrong_api_pattern / ai-sdk: no help 3 runs (0 wrong), Qurren 3 (0 wrong): $0.91, 144 s, 28.3 turns; wasted wrong run median $0.00
- wrong_api_pattern / marked: no help 3 runs (0 wrong), Qurren 3 (0 wrong): $0.38, 76 s, 6.7 turns; wasted wrong run median $0.00
- wrong_api_pattern / msw: no help 3 runs (1 wrong), Qurren 3 (0 wrong): $0.27, 47 s, 10.7 turns; wasted wrong run median $0.38
- bad_request_parameter / model-thinking: no help 5 runs (0 wrong), Qurren 5 (0 wrong): $0.94, 89 s, 5.0 turns; wasted wrong run median $0.00
- bad_request_parameter / model-openai: no help 3 runs (3 wrong), Qurren 3 (0 wrong): $0.69, 111 s, 22.3 turns; wasted wrong run median $0.75
