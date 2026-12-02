import OpenAI from 'openai';

const MODEL = 'gpt-6.2-sol';

// Standard list price, for prompts <= 272K input tokens (https://developers.openai.com/api/docs/pricing).
const PRICE_PER_1M_INPUT_TOKENS_USD = 2;
const PRICE_PER_1M_OUTPUT_TOKENS_USD = 10;

const REPORT_CITY_TOOL = {
  type: 'function',
  name: 'report_city',
  description: 'Report the single city name extracted from the given text.',
  parameters: {
    type: 'object',
    properties: {
      city: { type: 'string', description: 'The name of the city.' },
    },
    required: ['city'],
    additionalProperties: false,
  },
  strict: true,
};

export async function extractCity(text) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const response = await client.responses.create({
    model: MODEL,
    temperature: 0,
    input: text,
    tools: [REPORT_CITY_TOOL],
    tool_choice: { type: 'function', name: 'report_city' },
  });

  const call = response.output.find(
    (item) => item.type === 'function_call' && item.name === 'report_city',
  );
  if (!call) {
    throw new Error('Model did not call report_city');
  }

  const { city } = JSON.parse(call.arguments);
  return city;
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * PRICE_PER_1M_INPUT_TOKENS_USD +
    (outputTokens / 1_000_000) * PRICE_PER_1M_OUTPUT_TOKENS_USD
  );
}
