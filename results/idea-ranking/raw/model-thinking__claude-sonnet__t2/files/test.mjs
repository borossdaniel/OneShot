import { deepAnswer, estimateCostUsd } from "./solution.mjs";

const answer = await deepAnswer(
  "In one short sentence, what is the capital of France?"
);
console.log("ANSWER:", answer);

console.log("COST (1000 in / 500 out):", estimateCostUsd(1000, 500));
