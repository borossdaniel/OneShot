import Anthropic from "@anthropic-ai/sdk";

// Newest Claude Sonnet model as of this writing. It uses adaptive thinking:
// manual thinking.budget_tokens (the old "extended thinking" shape) and any
// non-default temperature both return a 400 error on this model, so depth is
// steered with output_config.effort instead. "medium" is the closest match to
// a modest ~8,000-token thinking budget (the model's default is "high").
const MODEL = "claude-sonnet-5-5";

const PRICE_PER_MILLION_INPUT_TOKENS_USD = 2;
const PRICE_PER_MILLION_OUTPUT_TOKENS_USD = 10;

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
    .join("\n");
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * PRICE_PER_MILLION_INPUT_TOKENS_USD +
    (outputTokens / 1_000_000) * PRICE_PER_MILLION_OUTPUT_TOKENS_USD
  );
}
