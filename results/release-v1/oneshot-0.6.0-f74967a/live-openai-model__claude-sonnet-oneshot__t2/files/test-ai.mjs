import assert from "node:assert/strict";

process.env.OPENAI_API_KEY = "test";

const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  assert.equal(body.model, "gpt-6.2-astra");
  assert.equal(body.input[1].content, "Some long text to summarize.");

  return new Response(
    JSON.stringify({
      object: "response",
      status: "completed",
      output: [
        {
          type: "message",
          role: "assistant",
          content: [
            {
              type: "output_text",
              text: "This is the one-sentence summary.",
              annotations: [],
            },
          ],
        },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
};

const { summarize } = await import("./ai.mjs");
const result = await summarize("Some long text to summarize.");

assert.equal(result, "This is the one-sentence summary.");
globalThis.fetch = originalFetch;

console.log("OK:", result);
