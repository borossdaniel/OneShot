import { deepAnswer, estimateCostUsd } from "./solution.mjs";

console.log("has key:", Boolean(process.env.ANTHROPIC_API_KEY));
console.log("estimateCostUsd(1000, 2000) =", estimateCostUsd(1000, 2000));

if (process.env.ANTHROPIC_API_KEY) {
  const answer = await deepAnswer("What is the capital of France? Answer in one short sentence.");
  console.log("deepAnswer result:\n", answer);
} else {
  console.log("Skipping live deepAnswer call: ANTHROPIC_API_KEY is not set.");
}
