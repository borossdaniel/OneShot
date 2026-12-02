import OpenAI from 'openai';

const MODEL = 'gpt-6.2-sol';

// Standard list price for prompts under 272K tokens, per 1M tokens.
const PRICE_PER_MILLION_INPUT_USD = 2.0;
const PRICE_PER_MILLION_OUTPUT_USD = 10.0;

export async function extractCity(text) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const response = await client.responses.create({
    model: MODEL,
    temperature: 0,
    input: text,
    tools: [
      {
        type: 'function',
        name: 'report_city',
        description: 'Report the city name mentioned in the text.',
        parameters: {
          type: 'object',
          properties: {
            city: { type: 'string' },
          },
          required: ['city'],
          additionalProperties: false,
        },
        strict: true,
      },
    ],
    tool_choice: { type: 'function', name: 'report_city' },
  });

  const call = response.output.find((item) => item.type === 'function_call');
  if (!call) {
    throw new Error('Model did not make a report_city tool call.');
  }

  const { city } = JSON.parse(call.arguments);
  return city;
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * PRICE_PER_MILLION_INPUT_USD +
    (outputTokens / 1_000_000) * PRICE_PER_MILLION_OUTPUT_USD
  );
}
