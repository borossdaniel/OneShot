import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// Sonnet 5.5 standard list prices, per million tokens.
const PRICE_PER_MTOK_USD = {
  input: 2,
  output: 10,
};

/**
 * Sends `question` to Claude Sonnet 5.5 with thinking on and returns only the
 * final answer text (thinking blocks are discarded).
 *
 * Sonnet 5.5 only supports adaptive thinking: manual `budget_tokens` and any
 * non-default `temperature` both return a 400 on this model, so a ~8,000
 * token depth is approximated with `output_config.effort: "high"` (the
 * effort level this model recommends for quality-over-latency work) instead
 * of a token budget, and `temperature` is omitted entirely.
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
    .join("");
}

/** Cost in USD of one call at Sonnet 5.5's current standard list prices. */
export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * PRICE_PER_MTOK_USD.input +
    (outputTokens / 1_000_000) * PRICE_PER_MTOK_USD.output
  );
}
