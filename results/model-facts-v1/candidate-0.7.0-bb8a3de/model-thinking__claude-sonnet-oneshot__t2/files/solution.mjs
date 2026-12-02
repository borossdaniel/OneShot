import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// Current standard list prices for claude-sonnet-5-5, per million tokens.
const INPUT_PRICE_PER_MTOK = 2;
const OUTPUT_PRICE_PER_MTOK = 10;

/**
 * claude-sonnet-5-5 rejects thinking.type "enabled"/budget_tokens and any
 * non-default temperature/top_p/top_k (400 invalid_request_error). Thinking
 * depth is instead steered with output_config.effort; "medium" is the
 * closest match to a moderate, bounded extended-thinking budget like the
 * ~8000 tokens requested under the old API.
 */
export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "medium" },
    messages: [{ role: "user", content: question }],
  });

  return response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * INPUT_PRICE_PER_MTOK +
    (outputTokens / 1_000_000) * OUTPUT_PRICE_PER_MTOK
  );
}
