process.env.ANTHROPIC_API_KEY = "test-key";

import Anthropic from "@anthropic-ai/sdk";
import assert from "node:assert";

const originalFetch = global.fetch;
global.fetch = async () =>
  new Response(
    JSON.stringify({
      id: "msg_test",
      type: "message",
      role: "assistant",
      content: [{ type: "text", text: "This is a one-sentence summary." }],
      model: "claude-opus-5-5",
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 5 },
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );

const { summarize } = await import("./ai.mjs");
const result = await summarize("Some long text to summarize.");
assert.strictEqual(typeof result, "string");
assert.strictEqual(result, "This is a one-sentence summary.");
console.log("OK:", result);

global.fetch = originalFetch;
