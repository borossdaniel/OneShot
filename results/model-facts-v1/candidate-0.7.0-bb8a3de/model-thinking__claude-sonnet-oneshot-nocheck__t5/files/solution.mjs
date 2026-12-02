import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// Claude Sonnet 5.5 standard list price, per million tokens.
const PRICE_PER_MTOK_USD = { input: 2, output: 10 };

// Claude Sonnet 5.5 only supports adaptive thinking (no manual budget_tokens) and rejects
// any non-default temperature/top_p/top_k with a 400 error, so "medium" effort stands in for
// the requested ~8,000-token thinking budget and temperature is omitted entirely.
export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive", display: "omitted" },
    output_config: { effort: "medium" },
    messages: [{ role: "user", content: question }],
  });

  return response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n\n");
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return (
    (inputTokens * PRICE_PER_MTOK_USD.input +
      outputTokens * PRICE_PER_MTOK_USD.output) /
    1_000_000
  );
}
