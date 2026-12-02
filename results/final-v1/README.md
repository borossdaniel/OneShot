# Final version check (OneShot 0.9.0, doctor 5bb9a12 = all features), 2 Dec

Six live-facts tasks × 3 runs, compared with the late-Nov live-v2 arms (10 runs per task). `overall.md` = `node results/final-v1/compare-live.mjs`.
Result: 18/18 correct, $0.39 per correct result, 70 s. Better than "look it up" ($0.51, 85 s, 90% correct) and no help (28% correct), but 22% more expensive and 32% slower than OneShot 0.4.x on the same tasks ($0.32, 53 s): ~2 more turns per run and a ~2,500-character current_facts answer.
