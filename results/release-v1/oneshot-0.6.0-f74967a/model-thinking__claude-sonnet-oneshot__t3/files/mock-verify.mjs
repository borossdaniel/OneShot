import Anthropic from "@anthropic-ai/sdk";
import assert from "node:assert/strict";

let capturedBody;
const fakeFetch = async (url, init) => {
  capturedBody = JSON.parse(init.body);
  return new Response(
    JSON.stringify({
      id: "msg_fake",
      type: "message",
      role: "assistant",
      model: capturedBody.model,
      content: [
        { type: "thinking", thinking: "", signature: "sig123" },
        { type: "text", text: "The sky is blue because of Rayleigh scattering." },
      ],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 12, output_tokens: 34 },
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
};

const client = new Anthropic({ apiKey: "test", fetch: fakeFetch });

const response = await client.messages.create({
  model: "claude-sonnet-5-5",
  max_tokens: 16000,
  thinking: { type: "adaptive" },
  output_config: { effort: "medium" },
  messages: [{ role: "user", content: "Why is the sky blue?" }],
});

const answer = response.content
  .filter((block) => block.type === "text")
  .map((block) => block.text)
  .join("");

assert.equal(answer, "The sky is blue because of Rayleigh scattering.");
assert.equal(capturedBody.model, "claude-sonnet-5-5");
assert.equal(capturedBody.max_tokens, 16000);
assert.deepEqual(capturedBody.thinking, { type: "adaptive" });
assert.deepEqual(capturedBody.output_config, { effort: "medium" });
assert.equal("temperature" in capturedBody, false);

console.log("OK: request body shape and response parsing both verified.");
console.log("Captured request body:", JSON.stringify(capturedBody, null, 2));
