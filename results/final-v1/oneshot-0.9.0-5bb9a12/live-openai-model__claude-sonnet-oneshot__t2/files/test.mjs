import { summarize } from "./ai.mjs";

const result = await summarize(
  "The quick brown fox jumps over the lazy dog. This sentence is famous because it contains every letter of the English alphabet, making it useful for testing typewriters, fonts, and keyboards.",
);

console.log("SUMMARY:", result);
