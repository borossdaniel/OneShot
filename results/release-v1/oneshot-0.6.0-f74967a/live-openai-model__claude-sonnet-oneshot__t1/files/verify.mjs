process.env.OPENAI_API_KEY = "test";

const fakeSummary = "The fox jumps over the dog.";

globalThis.fetch = async () =>
  new Response(
    JSON.stringify({
      object: "response",
      status: "completed",
      output: [
        {
          type: "message",
          role: "assistant",
          content: [{ type: "output_text", text: fakeSummary, annotations: [] }],
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );

const { summarize } = await import("./ai.mjs");
const result = await summarize("The quick brown fox jumps over the lazy dog.");

if (result !== fakeSummary) {
  throw new Error(`Unexpected result: ${result}`);
}

console.log("OK:", result);
