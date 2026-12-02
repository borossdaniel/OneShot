import OpenAI from "openai";

const MODEL = "gpt-6.2-sol";

// Standard tier list price for prompts under 272K tokens, per OpenAI's pricing page.
const INPUT_PRICE_PER_MILLION_USD = 2.0;
const OUTPUT_PRICE_PER_MILLION_USD = 10.0;

export async function extractCity(text) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const response = await client.chat.completions.create({
    model: MODEL,
    temperature: 0,
    messages: [{ role: "user", content: text }],
    tools: [
      {
        type: "function",
        function: {
          name: "report_city",
          description: "Report the city mentioned in the text.",
          parameters: {
            type: "object",
            properties: {
              city: { type: "string", description: "The name of the city." },
            },
            required: ["city"],
            additionalProperties: false,
          },
        },
      },
    ],
    tool_choice: {
      type: "function",
      function: { name: "report_city" },
    },
  });

  const toolCall = response.choices[0].message.tool_calls[0];
  const args = JSON.parse(toolCall.function.arguments);
  return args.city;
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * INPUT_PRICE_PER_MILLION_USD +
    (outputTokens / 1_000_000) * OUTPUT_PRICE_PER_MILLION_USD
  );
}
