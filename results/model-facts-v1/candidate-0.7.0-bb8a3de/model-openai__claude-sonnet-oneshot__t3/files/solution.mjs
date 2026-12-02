import OpenAI from "openai";

const MODEL = "gpt-6.2-sol";

// gpt-6.2-sol is a reasoning model served via the Responses API; it rejects
// temperature/top_p entirely (HTTP 400), so determinism relies on the model's
// own deterministic decoding rather than a temperature knob.
const CITY_TOOL = {
  type: "function",
  name: "report_city",
  description: "Report the city name extracted from the input text.",
  parameters: {
    type: "object",
    properties: {
      city: { type: "string", description: "The extracted city name." },
    },
    required: ["city"],
    additionalProperties: false,
  },
  strict: true,
};

export async function extractCity(text) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const response = await client.responses.create({
    model: MODEL,
    input: [
      {
        role: "user",
        content: `Extract the city name mentioned in the following text and report it by calling the report_city tool.\n\nText: ${text}`,
      },
    ],
    tools: [CITY_TOOL],
    tool_choice: { type: "function", name: "report_city" },
  });

  const call = response.output.find((item) => item.type === "function_call");
  if (!call) {
    throw new Error("Model did not make a report_city tool call.");
  }

  const { city } = JSON.parse(call.arguments);
  return city;
}

const INPUT_USD_PER_MTOK = 2;
const OUTPUT_USD_PER_MTOK = 10;

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens * INPUT_USD_PER_MTOK) / 1_000_000 +
    (outputTokens * OUTPUT_USD_PER_MTOK) / 1_000_000
  );
}
