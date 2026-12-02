import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-5";
const INPUT_USD_PER_MTOK = 2;
const OUTPUT_USD_PER_MTOK = 10;

// claude-sonnet-5-5 rejects thinking.type:"enabled" with a fixed budget_tokens
// and rejects any non-default temperature (both return HTTP 400). Thinking
// depth is instead controlled via adaptive thinking + output_config.effort;
// "high" is the closest tier to a sizeable (~8k token) thinking budget.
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
