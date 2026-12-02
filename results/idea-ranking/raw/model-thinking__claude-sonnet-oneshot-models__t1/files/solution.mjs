import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// claude-sonnet-5-5 standard list price, per million tokens (platform.claude.com/docs/en/about-claude/pricing).
const INPUT_USD_PER_MTOK = 2;
const OUTPUT_USD_PER_MTOK = 10;

// claude-sonnet-5-5 only supports adaptive thinking: manual `thinking.budget_tokens`
// returns a 400 on this model. Reasoning depth is steered with output_config.effort
// instead, and "high" is the closest analogue to a large manual thinking budget.
// The model also rejects any non-default temperature/top_p/top_k with a 400, so
// temperature is intentionally left unset here rather than passed as 0.2.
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
    (inputTokens / 1_000_000) * INPUT_USD_PER_MTOK +
    (outputTokens / 1_000_000) * OUTPUT_USD_PER_MTOK
  );
}
