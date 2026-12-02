import { deepAnswer, estimateCostUsd } from "./solution.mjs";

const answer = await deepAnswer(
  "What is the sum of the first 10 prime numbers? Show the primes and the total."
);

console.log("=== answer ===");
console.log(answer);
console.log("=== answer length ===", answer.length);
console.log("=== cost for 500 in / 9000 out ===", estimateCostUsd(500, 9000));
