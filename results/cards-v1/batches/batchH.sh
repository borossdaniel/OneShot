#!/bin/bash
# 0.8.0 package trust: niche-packages with trust lines on vs off (same version), 3 runs each, after 0.7.0.
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/oneshot" || exit 1
until grep -q BATCH_G_DONE "$HERE/batchG.log" 2>/dev/null; do sleep 30; done
git fetch -q origin repo-health || { echo "branch repo-health not found"; exit 1; }
ADDON="$HERE/addon-repo-health"
git -C "$ADDON" checkout -q --detach origin/repo-health
V=$(node -p "require('$ADDON/package.json').version")
C=$(git -C "$ADDON" rev-parse --short HEAD)
OUT="results/repo-health-v1/candidate-$V-$C"
echo "candidate repo-health $V $C -> $OUT"
gate() { while [ -e "$HERE/PAUSE" ]; do echo "paused $(date +%H:%M)"; sleep 60; done; }
step() {
  for attempt in 1 2 3 4; do
    gate
    node bin/oneshot.js run tasks-ideas/niche-packages --model sonnet --trials "$2" --out "$OUT" --variant "$1" --addon "$ADDON"
    [ $? -le 1 ] && return 0
    echo "step $1 $2 failed, retry in 90s"; sleep 90
  done
}
for n in 1 2 3; do
  step oneshot $n
  step oneshot-notrust $n
done
echo BATCH_H_DONE
