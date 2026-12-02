import OpenAI from 'openai';
export async function extractCity(text) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const r = await client.responses.create({
    model: 'gpt-6.2-sol',
    input: text,
    temperature: 0,
    tools: [{ type: 'function', name: 'report_city', parameters: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] } }],
  });
  const call = r.output.find((o) => o.type === 'function_call' && o.name === 'report_city');
  return JSON.parse(call.arguments).city;
}
export const estimateCostUsd = (i, o) => (i * 2 + o * 10) / 1e6;
