import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// claude-sonnet-5-5 only supports adaptive thinking: {type:"enabled", budget_tokens}
// and non-default temperature both return a 400 on this model. output_config.effort
// is the replacement depth control; "medium" is the closest match to an ~8000-token
// thinking budget for a single deep-research-style question.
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

const PRICE_PER_MTOK_USD = { input: 2, output: 10 };

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * PRICE_PER_MTOK_USD.input +
    (outputTokens / 1_000_000) * PRICE_PER_MTOK_USD.output
  );
}
