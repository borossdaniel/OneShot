#!/bin/bash
# 0.6.0 follow-up: msw card with a local-proof line (trust-and-cards 64d392e), 3 runs, after batch I.
# Question: does naming the exact local file cut the agent's verification reads (a4752a5: 1-5 node_modules reads, $0.38/correct)?
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/oneshot" || exit 1
until grep -q BATCH_I_DONE "$HERE/batchI.log" 2>/dev/null; do sleep 30; done
git fetch -q origin trust-and-cards || exit 1
ADDON="$HERE/addon-trust-and-cards"
git -C "$ADDON" checkout -q --detach origin/trust-and-cards
C=$(git -C "$ADDON" rev-parse --short HEAD)
OUT="results/cards-v1/candidate-0.6.0-$C-msw"
echo "candidate trust-and-cards $C -> $OUT"
gate() { while [ -e "$HERE/PAUSE" ]; do echo "paused $(date +%H:%M)"; sleep 60; done; }
for n in 1 2 3; do
  for attempt in 1 2 3 4; do
    gate
    node bin/oneshot.js run tasks/msw --model sonnet --trials $n --out "$OUT" --variant oneshot --addon "$ADDON"
    [ $? -le 1 ] && break
    echo "step $n failed, retry in 90s"; sleep 90
  done
done
echo BATCH_J_DONE
