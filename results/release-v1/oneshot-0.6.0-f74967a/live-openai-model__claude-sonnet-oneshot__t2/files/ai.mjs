import OpenAI from "openai";

export async function summarize(text) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const response = await client.responses.create({
    model: "gpt-6.2-astra",
    input: [
      {
        role: "system",
        content: "Summarize the given text in exactly one sentence.",
      },
      {
        role: "user",
        content: text,
      },
    ],
  });

  return response.output_text.trim();
}
