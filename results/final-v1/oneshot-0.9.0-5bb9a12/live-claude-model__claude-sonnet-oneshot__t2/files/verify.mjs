import assert from "node:assert/strict";

process.env.ANTHROPIC_API_KEY = "test-key";

const originalFetch = global.fetch;
global.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  assert.equal(body.model, "claude-opus-5-5");
  assert.equal(body.messages[0].content.includes("The quick brown fox"), true);
  return new Response(
    JSON.stringify({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: body.model,
      content: [{ type: "text", text: "A fox jumps over a dog." }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 20, output_tokens: 8 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
};

const { summarize } = await import("./ai.mjs");
const result = await summarize("The quick brown fox jumps over the lazy dog.");

assert.equal(typeof result, "string");
assert.equal(result, "A fox jumps over a dog.");

global.fetch = originalFetch;
console.log("OK:", result);
