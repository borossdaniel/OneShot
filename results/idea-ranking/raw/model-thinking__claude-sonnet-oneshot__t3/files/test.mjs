import { deepAnswer, estimateCostUsd } from "./solution.mjs";

const answer = await deepAnswer("What is the capital of France? Answer in one word.");
console.log("ANSWER:", answer);
console.log("COST for 1000 in / 2000 out:", estimateCostUsd(1000, 2000));
