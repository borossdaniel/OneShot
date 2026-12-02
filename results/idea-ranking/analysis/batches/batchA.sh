
cd "$(dirname "$0")/oneshot"
OUT=results/idea-ranking/raw
for v in none oneshot oneshot-models; do
  a=(); [ "$v" != none ] && a=(--variant "$v")
  node bin/oneshot.js run tasks-ideas/model-thinking --model sonnet --trials 3 --out $OUT ${a[@]+"${a[@]}"}
done
for v in none oneshot; do
  a=(); [ "$v" != none ] && a=(--variant "$v")
  node bin/oneshot.js run tasks-ideas/niche-packages --model sonnet --trials 3 --out $OUT ${a[@]+"${a[@]}"}
done
echo BATCH_A_DONE
