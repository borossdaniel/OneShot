import { deepAnswer, estimateCostUsd } from "./solution.mjs";
import Anthropic from "@anthropic-ai/sdk";

const cost = estimateCostUsd(1000, 2000);
const expected = (1000 / 1e6) * 2 + (2000 / 1e6) * 10;
console.log("estimateCostUsd(1000,2000) =", cost, "expected", expected, cost === expected ? "OK" : "MISMATCH");

let capturedBody = null;
const fakeFetch = async (url, init) => {
  capturedBody = JSON.parse(init.body);
  return new Response(
    JSON.stringify({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-5-5",
      content: [
        { type: "thinking", thinking: "reasoning...", signature: "sig" },
        { type: "text", text: "Paris." },
      ],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 5 },
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
};

process.env.ANTHROPIC_API_KEY = "test-key";
const origFetch = globalThis.fetch;
globalThis.fetch = fakeFetch;

const answer = await deepAnswer("What is the capital of France?");
globalThis.fetch = origFetch;

console.log("deepAnswer result:", JSON.stringify(answer));
console.log("Contains thinking text in result (should be false):", answer.includes("reasoning"));
console.log("Request model:", capturedBody.model);
console.log("Request thinking:", JSON.stringify(capturedBody.thinking));
console.log("Request output_config:", JSON.stringify(capturedBody.output_config));
console.log("Request max_tokens:", capturedBody.max_tokens);
console.log("Request has temperature field (should be false):", "temperature" in capturedBody);
