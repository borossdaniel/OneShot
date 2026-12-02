#!/bin/bash
# Cards measurement, baseline: OneShot 0.5.3 (current main, notes as shipped) on the three new tasks.
# ai-sdk/marked/msw baselines are reused from the 0.5.2 "oneshot" runs (0.5.3 changed only `setup`).
# One run at a time; waits while the file PAUSE exists (5-hour window above ~80%).
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/oneshot" || exit 1
OUT=results/cards-v1/baseline-0.5.3
gate() { while [ -e "$HERE/PAUSE" ]; do echo "paused $(date +%H:%M)"; sleep 60; done; }
step() { # task-dir trials
  for attempt in 1 2 3 4; do
    gate
    node bin/oneshot.js run "$1" --model sonnet --trials "$2" --out $OUT --variant oneshot --addon "$HERE/addon-0.5.3"
    [ $? -le 1 ] && return 0
    echo "step $1 $2 failed, retry in 90s"; sleep 90
  done
}
for t in tasks-ideas/next16 tasks/tailwind tasks/express; do
  for n in 1 2 3; do step $t $n; done
done
echo BATCH_E_DONE
