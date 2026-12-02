#!/bin/bash
# Idea 6 (setup advisor): same cheap task with the benchmark's clean setup vs the machine's full setup.
cd "$(dirname "$0")/oneshot" || exit 1
OUT=results/idea-ranking/raw
node bin/oneshot.js run tasks/zod --model sonnet --trials 3 --out $OUT
node bin/oneshot.js run tasks/zod --model sonnet --trials 3 --out $OUT --variant usersetup
echo BATCH_C_DONE
