import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// claude-sonnet-5-5 standard list price, USD per million tokens
// (platform.claude.com/docs/en/about-claude/models/overview, checked 2026-12-02)
const PRICE_PER_MTOK_USD = { input: 2, output: 10 };

// claude-sonnet-5-5 (4.7+ generation) rejects manual thinking.budget_tokens
// and non-default temperature with a 400 error; adaptive thinking + effort
// is the only supported way to control reasoning depth on this model.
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
    .join("\n");
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens / 1_000_000) * PRICE_PER_MTOK_USD.input +
    (outputTokens / 1_000_000) * PRICE_PER_MTOK_USD.output
  );
}
