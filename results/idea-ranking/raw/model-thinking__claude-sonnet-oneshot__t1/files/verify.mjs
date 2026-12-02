import { deepAnswer, estimateCostUsd } from "./solution.mjs";

console.log("estimateCostUsd(1000, 500) =", estimateCostUsd(1000, 500));
console.log("estimateCostUsd(1_000_000, 1_000_000) =", estimateCostUsd(1_000_000, 1_000_000));

if (!process.env.ANTHROPIC_API_KEY) {
  console.log("ANTHROPIC_API_KEY not set - skipping live API call.");
  process.exit(0);
}

const answer = await deepAnswer(
  "In one short paragraph, what is the Euclidean algorithm?"
);
console.log("--- answer ---");
console.log(answer);
