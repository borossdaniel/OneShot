import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// Current standard list prices for claude-sonnet-5-5 (per million tokens).
const PRICE_PER_MTOK_USD = {
  input: 2,
  output: 10,
};

// claude-sonnet-5-5 only supports adaptive thinking (no thinking.budget_tokens,
// and it rejects any temperature/top_p/top_k value, default or not). "medium"
// effort is the closest adaptive equivalent to a ~8,000 token thinking budget.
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
    (inputTokens / 1_000_000) * PRICE_PER_MTOK_USD.input +
    (outputTokens / 1_000_000) * PRICE_PER_MTOK_USD.output
  );
}
