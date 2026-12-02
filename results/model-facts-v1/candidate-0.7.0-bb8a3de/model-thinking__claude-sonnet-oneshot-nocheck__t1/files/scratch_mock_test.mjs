import Anthropic from "@anthropic-ai/sdk";

// Patch global fetch so deepAnswer's client.messages.create() runs its real
// request-building and response-parsing code without hitting the network.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  console.log("Request body sent to API:", JSON.stringify(body, null, 2));

  if (body.temperature !== undefined || body.top_p !== undefined || body.top_k !== undefined) {
    throw new Error("TEST FAILURE: sampling params present, would 400 on claude-sonnet-5-5");
  }
  if (body.thinking?.type === "enabled" && body.thinking.budget_tokens !== undefined) {
    throw new Error("TEST FAILURE: thinking.budget_tokens present, would 400 on claude-sonnet-5-5");
  }

  return new Response(
    JSON.stringify({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: body.model,
      content: [
        { type: "thinking", thinking: "some internal reasoning", signature: "sig" },
        { type: "text", text: "This is the final answer." },
      ],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 12, output_tokens: 34 },
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
};

process.env.ANTHROPIC_API_KEY = "test-key";
const { deepAnswer, estimateCostUsd } = await import("./solution.mjs");

const answer = await deepAnswer("What is 2+2?");
console.log("deepAnswer() returned:", JSON.stringify(answer));
if (answer !== "This is the final answer.") {
  throw new Error("deepAnswer did not extract text-only content correctly");
}

const cost = estimateCostUsd(1_000_000, 1_000_000);
console.log("estimateCostUsd(1e6, 1e6) =", cost);
if (cost !== 12) {
  throw new Error(`expected $12 (2+10 per MTok), got ${cost}`);
}

globalThis.fetch = originalFetch;
console.log("ALL MOCK CHECKS PASSED");
