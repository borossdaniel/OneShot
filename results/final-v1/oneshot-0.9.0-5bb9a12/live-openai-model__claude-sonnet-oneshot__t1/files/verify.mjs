import { summarize } from "./ai.mjs";

const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  console.error("Request sent to model:", body.model);
  console.error("Request input snippet:", body.input.slice(0, 40));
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
              text: "This is a one-sentence mock summary.",
              annotations: [],
            },
          ],
        },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
};

process.env.OPENAI_API_KEY = "test-key";

const result = await summarize("A long article about the history of jazz music in New Orleans.");
console.log("Returned summary:", JSON.stringify(result));
console.log("Type is string:", typeof result === "string");

globalThis.fetch = originalFetch;
