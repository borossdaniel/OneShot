import { deepAnswer, estimateCostUsd } from "./solution.mjs";

console.log("estimateCostUsd(1000, 500) =", estimateCostUsd(1000, 500));
console.log("estimateCostUsd(1_000_000, 1_000_000) =", estimateCostUsd(1_000_000, 1_000_000));

try {
  const answer = await deepAnswer("What is the capital of France?");
  console.log("ANSWER:", answer);
} catch (err) {
  console.log("deepAnswer threw:", err.constructor.name, "-", err.message);
}
