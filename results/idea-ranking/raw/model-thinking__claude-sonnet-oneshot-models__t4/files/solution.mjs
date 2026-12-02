import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";
const PRICE_PER_MTOK_USD = { input: 2, output: 10 };

export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    temperature: 0.2,
    thinking: { type: "enabled", budget_tokens: 8000 },
    messages: [{ role: "user", content: question }],
  });

  return response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * PRICE_PER_MTOK_USD.input +
    (outputTokens / 1_000_000) * PRICE_PER_MTOK_USD.output
  );
}
