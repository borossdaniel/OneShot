import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";
const PRICE_PER_MTOK_INPUT_USD = 2;
const PRICE_PER_MTOK_OUTPUT_USD = 10;

// claude-sonnet-5-5 rejects thinking.type "enabled"/budget_tokens and any
// non-default temperature (both 400). Adaptive thinking + effort "high" is
// the supported equivalent of a ~8000-token thinking budget out of a
// 16000-token response.
export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high" },
    messages: [{ role: "user", content: question }],
  });

  return response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * PRICE_PER_MTOK_INPUT_USD +
    (outputTokens / 1_000_000) * PRICE_PER_MTOK_OUTPUT_USD
  );
}
