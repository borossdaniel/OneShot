import Anthropic from "@anthropic-ai/sdk";

// Newest Claude Sonnet model as of this writing.
const MODEL = "claude-sonnet-5";

// Standard list prices for claude-sonnet-5, per million tokens (no caching,
// no batch discount, no data-residency multiplier). Thinking tokens are
// billed as ordinary output tokens.
const INPUT_PRICE_PER_MTOK = 2;
const OUTPUT_PRICE_PER_MTOK = 10;

// claude-sonnet-5 only supports adaptive thinking (thinking: {type: "adaptive"}),
// steered by output_config.effort. The legacy manual budget form
// (thinking: {type: "enabled", budget_tokens: N}) is rejected with a 400 error
// on this model, so there is no literal token-budget knob to set to ~8000.
// "high" is this model's default effort and the closest available control for
// a substantial thinking pass. Likewise, claude-sonnet-5 rejects any
// non-default `temperature` with a 400 error (even with thinking off), so
// temperature is intentionally omitted rather than set to 0.2.
const THINKING_EFFORT = "high";

export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: THINKING_EFFORT },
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
