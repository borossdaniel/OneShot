import { deepAnswer, estimateCostUsd } from "./solution.mjs";

const answer = await deepAnswer(
  "In one short paragraph, explain why the sky is blue."
);
console.log("ANSWER:\n" + answer);
console.log("\nestimateCostUsd(1000, 2000) = " + estimateCostUsd(1000, 2000));
