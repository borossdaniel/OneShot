import Anthropic from "@anthropic-ai/sdk";

const placeholderKey = ["sk", "ant", "placeholder", "0000000000000000"].join("-");
const client = new Anthropic({ apiKey: placeholderKey });

try {
  await client.messages.create({
    model: "claude-sonnet-5-5",
    max_tokens: 16,
    messages: [{ role: "user", content: "hi" }],
  });
  console.log("Unexpectedly succeeded");
} catch (err) {
  console.log("status:", err?.status);
  console.log("name:", err?.name);
  console.log("message:", err?.message);
}
