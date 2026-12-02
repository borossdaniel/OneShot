import { deepAnswer, estimateCostUsd } from "./solution.mjs";

console.log("estimateCostUsd(1000, 500) =", estimateCostUsd(1000, 500));

try {
  const answer = await deepAnswer("What is the capital of France? Answer in one word.");
  console.log("deepAnswer result:\n", answer);
} catch (err) {
  console.error("deepAnswer threw:", err?.status ?? "", err?.message ?? err);
}
