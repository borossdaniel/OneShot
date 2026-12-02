#!/bin/bash
# 0.7.0 model-facts measurement. Starts after the 0.6.0 batch (one run at a time); PAUSE gate.
#   model-thinking: 0.7.0 full (check_request) x5, 0.7.0 details without check_request x5
#                   (no-help baseline reused: results/idea-ranking/raw, 5 runs)
#   model-openai:   no help x3, 0.7.0 full x3
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/oneshot" || exit 1
until grep -q BATCH_F_DONE "$HERE/batchF.log" 2>/dev/null; do sleep 30; done
git fetch -q origin model-facts || { echo "branch model-facts not found"; exit 1; }
ADDON="$HERE/addon-model-facts"
git -C "$ADDON" checkout -q --detach origin/model-facts
V=$(node -p "require('$ADDON/package.json').version")
C=$(git -C "$ADDON" rev-parse --short HEAD)
OUT="results/model-facts-v1/candidate-$V-$C"
echo "candidate model-facts $V $C -> $OUT"
gate() { while [ -e "$HERE/PAUSE" ]; do echo "paused $(date +%H:%M)"; sleep 60; done; }
step() { # task variant trials [addon]
  local a=(); [ "$2" != none ] && a=(--variant "$2" --addon "$ADDON")
  local out="$OUT"; [ "$2" = none ] && out="results/model-facts-v1/none"
  for attempt in 1 2 3 4; do
    gate
    node bin/oneshot.js run "$1" --model sonnet --trials "$3" --out "$out" ${a[@]+"${a[@]}"}
    [ $? -le 1 ] && return 0
    echo "step $1 $2 $3 failed, retry in 90s"; sleep 90
  done
}
for n in 1 2 3 4 5; do
  step tasks-ideas/model-thinking oneshot $n
  step tasks-ideas/model-thinking oneshot-nocheck $n
done
for n in 1 2 3; do
  step tasks-ideas/model-openai none $n
  step tasks-ideas/model-openai oneshot $n
done
echo BATCH_G_DONE
