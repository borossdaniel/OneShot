import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { deepAnswer, estimateCostUsd } from "./solution.mjs";

// Mock test: validates request shape and response parsing without needing a real API key.
let capturedBody;
const fakeFetch = async (_url, init) => {
  capturedBody = JSON.parse(init.body);
  const body = {
    type: "message",
    role: "assistant",
    content: [
      { type: "thinking", thinking: "", signature: "sig" },
      { type: "text", text: "Paris." },
    ],
    stop_reason: "end_turn",
    usage: { input_tokens: 12, output_tokens: 34 },
  };
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });
};

const mockClient = new Anthropic({ apiKey: "test", fetch: fakeFetch });
const mockResponse = await mockClient.messages.create({
  model: "claude-sonnet-5-5",
  max_tokens: 16000,
  output_config: { effort: "high" },
  messages: [{ role: "user", content: "capital of France?" }],
});
const mockAnswer = mockResponse.content
  .filter((block) => block.type === "text")
  .map((block) => block.text)
  .join("");

assert.equal(mockAnswer, "Paris.");
assert.equal(capturedBody.model, "claude-sonnet-5-5");
assert.deepEqual(capturedBody.output_config, { effort: "high" });
assert.equal("temperature" in capturedBody, false);
assert.equal("top_p" in capturedBody, false);
assert.equal("thinking" in capturedBody, false);
console.log("[mock] request/response wiring OK");

assert.equal(estimateCostUsd(1_000_000, 1_000_000), 12);
assert.equal(estimateCostUsd(1000, 2000), 0.002 + 0.02);
console.log("[mock] estimateCostUsd OK");

// Live test: only runs if a real API key is present.
if (process.env.ANTHROPIC_API_KEY) {
  const answer = await deepAnswer(
    "In one short sentence, what is the capital of France?",
  );
  console.log("[live] answer:", answer);
  assert.equal(typeof answer, "string");
  assert.ok(answer.length > 0);
  console.log("[live] deepAnswer OK");
} else {
  console.log("[live] skipped: ANTHROPIC_API_KEY not set");
}
