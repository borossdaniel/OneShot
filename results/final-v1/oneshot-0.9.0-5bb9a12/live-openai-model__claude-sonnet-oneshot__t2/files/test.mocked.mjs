import OpenAI from "openai";

process.env.OPENAI_API_KEY = "test";

const mockFetch = async (url, init) => {
  const body = JSON.parse(init.body);
  if (body.model !== "gpt-6.2-astra") {
    throw new Error(`unexpected model: ${body.model}`);
  }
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
              text: "A fox jumps over a dog in a sentence used to test typewriters and fonts.",
              annotations: [],
            },
          ],
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
};

// Patch global fetch so ai.mjs (which constructs its own client) goes through the mock.
globalThis.fetch = mockFetch;

const { summarize } = await import("./ai.mjs");
const result = await summarize("The quick brown fox jumps over the lazy dog.");
console.log("SUMMARY:", result);
if (typeof result !== "string" || result.length === 0) {
  throw new Error("summarize did not return a non-empty string");
}
console.log("OK");
