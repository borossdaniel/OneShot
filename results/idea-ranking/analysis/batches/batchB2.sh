#!/bin/bash
# Fill-in pass after batch B: around 13:00 Claude Code's preflight got no answer 14 times (API/network trouble),
# so many trials never ran. This re-runs every missing trial, one at a time, retrying a step up to 4 times.
# Only FAILED runs (agent_error) that died on "Connection closed mid-response" (infrastructure, not the agent) are moved to raw-invalid/
# (kept for the record) so they are re-run. Then the 4 extra idea-3 runs (former batch D).
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/oneshot" || exit 1
OUT=results/idea-ranking/raw
BAD=results/idea-ranking/raw-invalid
mkdir -p "$BAD"
until grep -q BATCH_B_DONE "$HERE/batchB.log" 2>/dev/null; do sleep 30; done
gate() { while [ -e "$HERE/PAUSE" ]; do echo "paused $(date +%H:%M)"; sleep 60; done; }
invalidate() {
  for d in "$OUT"/*/; do
    f="$d/result.json"
    [ -f "$f" ] && grep -q '"ok": false' "$f" && grep -q '"category": "agent_error"' "$f" && grep -q "Connection closed mid-response\|API Error: 5\|overloaded" "$f" && mv "$d" "$BAD/" && echo "set aside $(basename "$d")"
  done
}
step() { # task-dir variant trials
  local a=(); [ "$2" != none ] && a=(--variant "$2")
  for attempt in 1 2 3 4; do
    gate
    invalidate
    node bin/oneshot.js run "$1" --model sonnet --trials "$3" --out $OUT ${a[@]+"${a[@]}"}
    rc=$?
    [ $rc -le 1 ] && return 0
    echo "step $1 $2 $3 failed (rc $rc), retry in 90s"; sleep 90
  done
}
for t in ai-sdk marked msw; do
  for v in none oneshot-nonotes oneshot; do
    for n in 1 2 3; do step tasks/$t $v $n; done
  done
done
echo BATCH_B2_DONE
for n in 4 5; do
  step tasks-ideas/model-thinking none $n
  step tasks-ideas/model-thinking oneshot-models $n
done
echo BATCH_D_DONE
