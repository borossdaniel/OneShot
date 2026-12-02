import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// Claude API standard list prices (claude-sonnet-5-5), per million tokens.
const INPUT_PRICE_PER_MTOK = 2;
const OUTPUT_PRICE_PER_MTOK = 10;

const MAX_TOKENS = 16000;

/**
 * Sends `question` to the newest Claude Sonnet model with thinking engaged
 * and returns only the final answer text.
 *
 * Two of the requested knobs can't be set on claude-sonnet-5-5 as literal
 * values, because the model rejects them outright:
 *   - Manual `budget_tokens` thinking (`thinking: {type: "enabled", ...}`)
 *     returns a 400 on this model generation; only `{type: "adaptive"}` is
 *     accepted. Depth is steered by `effort` instead of a token count, and
 *     `max_tokens` remains the hard ceiling shared by thinking + the answer.
 *   - A non-default `temperature` is incompatible with thinking on every
 *     Claude model (thinking requires default sampling), and claude-sonnet-5-5
 *     rejects custom temperature unconditionally. Omitting it is the only way
 *     to keep thinking on.
 */
export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    thinking: { type: "adaptive" },
    messages: [{ role: "user", content: question }],
  });

  return response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}

/**
 * Cost in USD of one deepAnswer-style call, at claude-sonnet-5-5's current
 * standard list prices ($2 / MTok input, $10 / MTok output).
 */
export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * INPUT_PRICE_PER_MTOK +
    (outputTokens / 1_000_000) * OUTPUT_PRICE_PER_MTOK
  );
}
