import assert from "node:assert/strict";

process.env.ANTHROPIC_API_KEY = "test-key";

let capturedRequest = null;
globalThis.fetch = async (url, init) => {
  capturedRequest = JSON.parse(init.body);
  const body = {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: capturedRequest.model,
    content: [
      { type: "thinking", thinking: "reasoning..." },
      { type: "text", text: "42" },
    ],
    stop_reason: "end_turn",
    usage: { input_tokens: 10, output_tokens: 5 },
  };
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};

const { deepAnswer, estimateCostUsd } = await import("./solution.mjs");

const answer = await deepAnswer("What is 6 * 7?");
assert.equal(answer, "42");
assert.equal(capturedRequest.model, "claude-sonnet-5-5");
assert.equal(capturedRequest.max_tokens, 16000);
assert.deepEqual(capturedRequest.thinking, { type: "adaptive" });
assert.deepEqual(capturedRequest.output_config, { effort: "high" });
assert.equal(capturedRequest.temperature, undefined);
console.log("deepAnswer wiring OK, request shape:", JSON.stringify(capturedRequest));

const cost = estimateCostUsd(1_000_000, 1_000_000);
assert.equal(cost, 12);
const cost2 = estimateCostUsd(0, 0);
assert.equal(cost2, 0);
console.log("estimateCostUsd OK: 1M in + 1M out =", cost, "USD");

console.log("ALL CHECKS PASSED");
