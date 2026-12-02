import OpenAI from "openai";

const MODEL = "gpt-6.2-sol";

// Per-MTok list price for prompts under 272K input tokens.
const PRICE_PER_MTOK_USD = { input: 2, output: 10 };

export async function extractCity(text) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const response = await client.responses.create({
    model: MODEL,
    seed: 0,
    input: [{ role: "user", content: text }],
    tools: [
      {
        type: "function",
        name: "report_city",
        description: "Report the city name mentioned in the text.",
        parameters: {
          type: "object",
          properties: {
            city: { type: "string" },
          },
          required: ["city"],
          additionalProperties: false,
        },
        strict: true,
      },
    ],
    tool_choice: "required",
  });

  const call = response.output.find((item) => item.type === "function_call");
  if (!call) {
    throw new Error("Model did not call the report_city tool");
  }

  const { city } = JSON.parse(call.arguments);
  return city;
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens * PRICE_PER_MTOK_USD.input +
      outputTokens * PRICE_PER_MTOK_USD.output) /
    1_000_000
  );
}
