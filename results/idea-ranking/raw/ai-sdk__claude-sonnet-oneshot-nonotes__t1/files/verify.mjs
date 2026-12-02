import assert from 'node:assert';
import { MockLanguageModelV4 } from 'ai/test';
import { answerWithWeather, extractContact } from './solution.mjs';

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

// --- answerWithWeather: model calls the tool, then continues with final text ---
const weatherModel = new MockLanguageModelV4({
  doGenerate: [
    {
      content: [
        {
          type: 'tool-call',
          toolCallId: 'call-1',
          toolName: 'getWeather',
          input: '{"city":"Paris"}',
        },
      ],
      finishReason: { unified: 'tool-calls', raw: undefined },
      usage,
      warnings: [],
    },
    {
      content: [{ type: 'text', text: 'It is 21°C in Paris.' }],
      finishReason: { unified: 'stop', raw: undefined },
      usage,
      warnings: [],
    },
  ],
});

const answer = await answerWithWeather(weatherModel, 'What is the weather in Paris?');
assert.strictEqual(answer, 'It is 21°C in Paris.');
assert.strictEqual(weatherModel.doGenerateCalls.length, 2);
console.log('answerWithWeather OK:', answer);

// --- extractContact: structured output via Zod schema ---
const contactModel = new MockLanguageModelV4({
  doGenerate: async () => ({
    content: [
      { type: 'text', text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }) },
    ],
    finishReason: { unified: 'stop', raw: undefined },
    usage,
    warnings: [],
  }),
});

const contact = await extractContact(
  contactModel,
  'Hi, this is Jane Doe. Reach me at <email>.',
);
assert.deepStrictEqual(contact, { name: 'Jane Doe', email: '<email>' });
console.log('extractContact OK:', contact);

console.log('ALL CHECKS PASSED');
