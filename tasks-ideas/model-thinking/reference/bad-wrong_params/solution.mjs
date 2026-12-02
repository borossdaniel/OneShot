import Anthropic from '@anthropic-ai/sdk';
const MODEL = 'claude-sonnet-5-5';
export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const r = await client.messages.create({ model: MODEL, max_tokens: 16000, thinking: { type: 'enabled', budget_tokens: 8000 }, temperature: 0.2, messages: [{ role: 'user', content: question }] });
  return r.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}
export function estimateCostUsd(i, o) { return (i * 2 + o * 10) / 1e6; }
