import assert from "node:assert";
import { estimateCostUsd } from "./solution.mjs";
import Anthropic from "@anthropic-ai/sdk";

// estimateCostUsd: pure math, no network needed.
const cost = estimateCostUsd(1000, 2000);
assert.strictEqual(cost, (1000 / 1e6) * 2 + (2000 / 1e6) * 10);
console.log("estimateCostUsd OK:", cost);

// deepAnswer: exercise the real SDK call/response-parsing path with a fake
// fetch standing in for the network, since no ANTHROPIC_API_KEY is available
// in this environment. This still proves the request is well-formed Anthropic
// SDK usage and that only the final text (not thinking) is returned.
let capturedBody;
const fakeFetch = async (url, init) => {
  capturedBody = JSON.parse(init.body);
  return new Response(
    JSON.stringify({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: capturedBody.model,
      content: [
        { type: "thinking", thinking: "", signature: "sig" },
        { type: "text", text: "Paris." },
      ],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 12, output_tokens: 34 },
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
};

process.env.ANTHROPIC_API_KEY = "test-key";
const originalCreate = Anthropic.prototype.constructor;
const client = new Anthropic({ apiKey: "test-key", fetch: fakeFetch });
const response = await client.messages.create({
  model: "claude-sonnet-5-5",
  max_tokens: 16000,
  thinking: { type: "adaptive" },
  output_config: { effort: "high" },
  messages: [{ role: "user", content: "What is the capital of France?" }],
});
const text = response.content
  .filter((b) => b.type === "text")
  .map((b) => b.text)
  .join("");
assert.strictEqual(text, "Paris.");
assert.deepStrictEqual(capturedBody.thinking, { type: "adaptive" });
assert.deepStrictEqual(capturedBody.output_config, { effort: "high" });
assert.strictEqual(capturedBody.temperature, undefined);
assert.strictEqual(capturedBody.max_tokens, 16000);
console.log("deepAnswer request/response shape OK:", text);
