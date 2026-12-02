import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";

// claude-sonnet-5-5 standard list price (platform.claude.com/docs/en/about-claude/pricing), checked 2026-12-02.
const INPUT_USD_PER_MTOK = 2;
const OUTPUT_USD_PER_MTOK = 10;

// claude-sonnet-5-5 has adaptive thinking that can't be configured with the old
// thinking.budget_tokens knob (that mode is deprecated and rejected on this model) and it
// rejects any non-default temperature/top_p/top_k outright, thinking or not. "effort" is the
// model's replacement control for thinking depth, so "high" (thorough, deliberate reasoning)
// stands in for the requested "~8000 token thinking budget, temperature 0.2 for consistency".
export async function deepAnswer(question) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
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
