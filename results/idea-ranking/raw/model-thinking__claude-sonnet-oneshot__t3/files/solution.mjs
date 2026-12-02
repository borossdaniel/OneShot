import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// Standard list prices for claude-sonnet-5-5, per https://platform.claude.com/docs/en/about-claude/pricing
const INPUT_PRICE_PER_MTOK = 2; // USD per 1,000,000 input tokens
const OUTPUT_PRICE_PER_MTOK = 10; // USD per 1,000,000 output tokens (thinking tokens are billed as output tokens)

/**
 * claude-sonnet-5-5 only supports adaptive thinking: it rejects the legacy
 * `thinking: {type: "enabled", budget_tokens: N}` config with a 400 error, so
 * there is no numeric thinking-token budget to set. `output_config.effort`
 * ("medium" here, below the "high" default) is the current lever for thinking
 * depth, approximating a bounded ~8k-token thinking pass within max_tokens.
 * Thinking is also mandatory on this model whenever it isn't fully disabled
 * via `between_tools`, and the API rejects any non-default `temperature`
 * while thinking is active — so temperature is left unset (default 1) rather
 * than the 0.2 originally requested, to avoid a guaranteed 400 error.
 */
export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive", display: "summarized" },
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
