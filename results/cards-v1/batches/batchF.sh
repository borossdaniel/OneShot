#!/bin/bash
# Cards measurement, candidate: the OneShot branch under test (default trust-and-cards), 6 tasks x 3 runs.
# Usage: bash batchF.sh [branch]   (run only after batch E is done; one run at a time; PAUSE gate)
HERE="$(cd "$(dirname "$0")" && pwd)"
BRANCH="${1:-trust-and-cards}"
cd "$HERE/oneshot" || exit 1
until grep -q BATCH_E_DONE "$HERE/batchE.log" 2>/dev/null; do sleep 30; done
git fetch -q origin "$BRANCH" || { echo "branch $BRANCH not found"; exit 1; }
ADDON="$HERE/addon-$BRANCH"
if [ -d "$ADDON" ]; then git -C "$ADDON" checkout -q --detach "origin/$BRANCH"; else git worktree add -q --detach "$ADDON" "origin/$BRANCH"; fi
V=$(node -p "require('$ADDON/package.json').version")
C=$(git -C "$ADDON" rev-parse --short HEAD)
OUT="results/cards-v1/candidate-$V-$C"
echo "candidate $BRANCH $V $C -> $OUT"
gate() { while [ -e "$HERE/PAUSE" ]; do echo "paused $(date +%H:%M)"; sleep 60; done; }
step() {
  for attempt in 1 2 3 4; do
    gate
    node bin/oneshot.js run "$1" --model sonnet --trials "$2" --out "$OUT" --variant oneshot --addon "$ADDON"
    [ $? -le 1 ] && return 0
    echo "step $1 $2 failed, retry in 90s"; sleep 90
  done
}
for t in tasks/ai-sdk tasks/marked tasks/msw tasks-ideas/next16 tasks/tailwind tasks/express; do
  for n in 1 2 3; do step $t $n; done
done
node results/cards-v1/compare.mjs results/cards-v1/baseline-0.5.3 "$OUT"
echo BATCH_F_DONE
