#!/bin/bash
# 0.9.0 doctor: does following its advice (Vercel plugin off) lower real task cost? zod, the machine's
# setup minus the Vercel plugin (CLI --settings, nothing on disk changes), 3 runs. Compare with
# results/idea-ranking/raw zod none ($0.22) and usersetup ($0.72). Starts after batch H.
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/oneshot" || exit 1
until grep -q BATCH_H_DONE "$HERE/batchH.log" 2>/dev/null; do sleep 30; done
gate() { while [ -e "$HERE/PAUSE" ]; do echo "paused $(date +%H:%M)"; sleep 60; done; }
for n in 1 2 3; do
  for attempt in 1 2 3 4; do
    gate
    node bin/oneshot.js run tasks/zod --model sonnet --trials $n --out results/doctor-v1/runs --variant usersetup-novercel
    [ $? -le 1 ] && break
    echo "step $n failed, retry in 90s"; sleep 90
  done
done
echo BATCH_I_DONE
