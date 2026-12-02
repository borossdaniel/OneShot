import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// Pricing in USD per million tokens, standard (non-batch) tier.
const PRICE_PER_MTOK = { input: 2, output: 10 };

// claude-sonnet-5-5 rejects thinking.type "enabled"/budget_tokens and any
// non-default temperature/top_p/top_k (HTTP 400). Thinking depth is instead
// controlled with thinking.type "adaptive" + output_config.effort, one of
// low/medium/high/xhigh/max. "medium" is the closest match to a ~8k-token
// thinking budget out of a 16k max_tokens response.
const THINKING_EFFORT = "medium";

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
    (inputTokens / 1_000_000) * PRICE_PER_MTOK.input +
    (outputTokens / 1_000_000) * PRICE_PER_MTOK.output
  );
}
