import { deepAnswer, estimateCostUsd } from "./solution.mjs";

const cost = estimateCostUsd(1000, 2000);
const expected = (1000 / 1_000_000) * 2 + (2000 / 1_000_000) * 10;
console.log(`estimateCostUsd(1000, 2000) = $${cost} (expected $${expected})`);
if (cost !== expected) {
  throw new Error("estimateCostUsd did not return the expected value");
}

if (!process.env.ANTHROPIC_API_KEY) {
  console.log(
    "ANTHROPIC_API_KEY is not set — skipping the live deepAnswer() call."
  );
  process.exit(0);
}

const answer = await deepAnswer(
  "In one sentence, what is the capital of France?"
);
console.log("deepAnswer() returned:\n" + answer);
