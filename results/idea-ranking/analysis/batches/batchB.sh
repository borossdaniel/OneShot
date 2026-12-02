#!/bin/bash
# Idea 1 (breaking-change notes): the tasks where agents install the right major but fight the new API.
# none = no help; oneshot-nonotes = OneShot 0.5.2 with its per-package notes switched off; oneshot = OneShot 0.5.2 as shipped (notes on).
# One run at a time. Waits for batch C, and waits whenever the file PAUSE exists (set when the 5-hour plan window is above ~80%).
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/oneshot" || exit 1
OUT=results/idea-ranking/raw
until grep -q BATCH_C_DONE "$HERE/batchC.log" 2>/dev/null; do sleep 20; done
gate() { while [ -e "$HERE/PAUSE" ]; do echo "paused $(date +%H:%M)"; sleep 60; done; }
for t in ai-sdk marked msw; do
  for v in none oneshot-nonotes oneshot; do
    a=(); [ "$v" != none ] && a=(--variant "$v")
    for n in 1 2 3; do
      gate
      node bin/oneshot.js run tasks/$t --model sonnet --trials $n --out $OUT ${a[@]+"${a[@]}"}
    done
  done
done
echo BATCH_B_DONE
