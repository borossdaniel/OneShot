#!/bin/bash
# Regression fix check: release-0.6.0 (everything in one version, short current_facts, trust off by default).
# 6 live tasks x 3 (vs 0.4.x $0.32/53 s and 0.9.0 $0.39/70 s) + Claude model-facts task x 3 (vs 0.7.0 5/5, $0.75, 130 s).
# One run at a time; PAUSE gate (usage ~78% / disk < 3 GB).
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/oneshot" || exit 1
git fetch -q origin release-0.6.0 || exit 1
ADDON="$HERE/addon-release"
if [ -d "$ADDON" ]; then git -C "$ADDON" checkout -q --detach origin/release-0.6.0; else git worktree add -q --detach "$ADDON" origin/release-0.6.0; fi
V=$(node -p "require('$ADDON/package.json').version")
C=$(git -C "$ADDON" rev-parse --short HEAD)
OUT="results/release-v1/oneshot-$V-$C"
echo "release $V $C -> $OUT"
gate() { while [ -e "$HERE/PAUSE" ]; do echo "paused $(date +%H:%M)"; sleep 60; done; }
step() {
  for attempt in 1 2 3 4; do
    gate
    node bin/oneshot.js run "$1" --model sonnet --trials "$2" --out "$OUT" --variant oneshot --addon "$ADDON"
    [ $? -le 1 ] && return 0
    echo "step $1 $2 failed, retry in 90s"; sleep 90
  done
}
for t in live-claude-model live-openai-model live-gh-actions live-dockerfile live-py-ci live-py-dockerfile; do
  for n in 1 2 3; do step tasks/$t $n; done
done
for n in 1 2 3; do step tasks-ideas/model-thinking $n; done
echo BATCH_L_DONE
