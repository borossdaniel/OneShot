import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// Standard list prices for claude-sonnet-5-5, per Anthropic's pricing page (USD / 1M tokens).
const INPUT_PRICE_PER_MTOK = 2;
const OUTPUT_PRICE_PER_MTOK = 10;

export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    // claude-sonnet-5-5 only supports adaptive thinking: manual `budget_tokens`
    // and non-default `temperature` both return a 400 error on this model, so
    // "medium" effort is the closest available stand-in for a ~8,000-token
    // thinking budget, and temperature is left at its (only allowed) default.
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
    (inputTokens * INPUT_PRICE_PER_MTOK + outputTokens * OUTPUT_PRICE_PER_MTOK) / 1_000_000
  );
}
