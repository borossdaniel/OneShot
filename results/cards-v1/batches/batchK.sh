#!/bin/bash
# Final version check for the selling points: OneShot 0.9.0 (doctor branch = all features) on the six live-facts
# tasks that already have no-help and "look it up" (web) arms from live-v2 (10 runs each, late Nov, OneShot 0.4.x).
# 3 runs per task, one at a time, after batch J. PAUSE gate (usage ~78% / disk < 3 GB).
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/oneshot" || exit 1
until grep -q BATCH_J_DONE "$HERE/batchJ.log" 2>/dev/null; do sleep 30; done
git fetch -q origin doctor || exit 1
ADDON="$HERE/addon-doctor"
git -C "$ADDON" checkout -q --detach origin/doctor
V=$(node -p "require('$ADDON/package.json').version")
C=$(git -C "$ADDON" rev-parse --short HEAD)
OUT="results/final-v1/oneshot-$V-$C"
echo "final $V $C -> $OUT"
gate() { while [ -e "$HERE/PAUSE" ]; do echo "paused $(date +%H:%M)"; sleep 60; done; }
for t in live-claude-model live-openai-model live-gh-actions live-dockerfile live-py-ci live-py-dockerfile; do
  for n in 1 2 3; do
    for attempt in 1 2 3 4; do
      gate
      node bin/oneshot.js run tasks/$t --model sonnet --trials $n --out "$OUT" --variant oneshot --addon "$ADDON"
      [ $? -le 1 ] && break
      echo "step $t $n failed, retry in 90s"; sleep 90
    done
  done
done
echo BATCH_K_DONE
