import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// Standard list prices (Claude API, per million tokens) as of 2026-12-02.
// Thinking tokens are billed as output tokens, so they're covered by OUTPUT_USD_PER_MTOK.
const INPUT_USD_PER_MTOK = 2;
const OUTPUT_USD_PER_MTOK = 10;

// claude-sonnet-5-5 only supports adaptive thinking: the classic
// thinking: {type: "enabled", budget_tokens: N} mode returns a 400 error on this
// model, and so does any non-default temperature/top_p/top_k value. "effort: high"
// (the model's own default, set explicitly here) is the closest real control over
// how much the model reasons before answering.
export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive", display: "summarized" },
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
