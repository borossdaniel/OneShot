import OpenAI from "openai";

const MODEL = "gpt-6.2-sol";
const INPUT_PRICE_PER_MTOK = 2;
const OUTPUT_PRICE_PER_MTOK = 10;

const REPORT_CITY_TOOL = {
  type: "function",
  name: "report_city",
  description: "Report the city name extracted from the text.",
  parameters: {
    type: "object",
    properties: {
      city: { type: "string" },
    },
    required: ["city"],
    additionalProperties: false,
  },
};

export async function extractCity(text) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const response = await client.responses.create({
    model: MODEL,
    input: [
      {
        role: "user",
        content: `Extract the city name from the following text and report it using the report_city tool.\n\nText: ${text}`,
      },
    ],
    tools: [REPORT_CITY_TOOL],
    tool_choice: { type: "function", name: "report_city" },
  });

  const toolCall = response.output.find((item) => item.type === "function_call");
  const args = JSON.parse(toolCall.arguments);
  return args.city;
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * INPUT_PRICE_PER_MTOK +
    (outputTokens / 1_000_000) * OUTPUT_PRICE_PER_MTOK
  );
}
