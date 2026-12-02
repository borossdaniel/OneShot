import { deepAnswer, estimateCostUsd } from "./solution.mjs";

const answer = await deepAnswer("What is 12 * 7? Answer with just the number.");
console.log("ANSWER:", answer);
console.log("COST:", estimateCostUsd(1000, 500));
