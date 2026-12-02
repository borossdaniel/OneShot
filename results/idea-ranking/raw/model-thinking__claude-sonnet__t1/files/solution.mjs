import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// Current standard list prices for claude-sonnet-5-5 (USD per million tokens).
const INPUT_PRICE_PER_MTOK = 2;
const OUTPUT_PRICE_PER_MTOK = 10;

/**
 * claude-sonnet-5-5 only accepts manual `thinking.budget_tokens` on earlier
 * model generations; on this model it 400s and thinking is adaptive, steered
 * by `output_config.effort` instead of a token count. It also rejects any
 * non-default `temperature`. `effort: "high"` (the model's own default) is
 * the closest available analog to "think thoroughly, within a ~8000-token
 * compute budget out of a 16000-token response".
 */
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
    .join("")
    .trim();
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * INPUT_PRICE_PER_MTOK +
    (outputTokens / 1_000_000) * OUTPUT_PRICE_PER_MTOK
  );
}
