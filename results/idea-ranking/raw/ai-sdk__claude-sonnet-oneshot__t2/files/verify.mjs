import { MockLanguageModelV4 } from "ai/test";
import { answerWithWeather, extractContact } from "./solution.mjs";

const weatherModel = new MockLanguageModelV4({
  doGenerate: [
    {
      content: [
        {
          type: "tool-call",
          toolCallId: "call-1",
          toolName: "getWeather",
          input: JSON.stringify({ city: "Paris" }),
        },
      ],
      finishReason: { unified: "tool-calls", raw: "tool-calls" },
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
    },
    {
      content: [
        { type: "text", text: "It is currently 21C in Paris." },
      ],
      finishReason: { unified: "stop", raw: "stop" },
      usage: { inputTokens: 20, outputTokens: 8, totalTokens: 28 },
    },
  ],
});

const weatherAnswer = await answerWithWeather(weatherModel, "What's the weather in Paris?");
console.log("answerWithWeather ->", JSON.stringify(weatherAnswer));
if (weatherAnswer !== "It is currently 21C in Paris.") {
  throw new Error("answerWithWeather did not return expected final text");
}

const contactModel = new MockLanguageModelV4({
  doGenerate: {
    content: [
      {
        type: "text",
        text: JSON.stringify({ name: "Jane Doe", email: "<email>" }),
      },
    ],
    finishReason: { unified: "stop", raw: "stop" },
    usage: { inputTokens: 15, outputTokens: 10, totalTokens: 25 },
    warnings: [],
  },
});

const contact = await extractContact(
  contactModel,
  "Hi, this is Jane Doe. You can reach me at <email>."
);
console.log("extractContact ->", JSON.stringify(contact));
if (contact.name !== "Jane Doe" || contact.email !== "<email>") {
  throw new Error("extractContact did not return expected object");
}

console.log("OK: both functions behave as expected");
