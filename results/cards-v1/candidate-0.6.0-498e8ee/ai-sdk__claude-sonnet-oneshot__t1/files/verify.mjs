import assert from 'node:assert/strict';
import { MockLanguageModelV4, mockValues } from 'ai/test';
import { answerWithWeather, extractContact } from './solution.mjs';

const weatherModel = new MockLanguageModelV4({
  doGenerate: mockValues(
    {
      content: [
        {
          type: 'tool-call',
          toolCallId: '1',
          toolName: 'getWeather',
          input: '{"city":"Paris"}',
        },
      ],
      finishReason: { unified: 'tool-calls' },
      usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
      warnings: [],
    },
    {
      content: [{ type: 'text', text: 'It is 21C in Paris.' }],
      finishReason: { unified: 'stop' },
      usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
      warnings: [],
    },
  ),
});

const weatherAnswer = await answerWithWeather(weatherModel, 'What is the weather in Paris?');
console.log('answerWithWeather ->', weatherAnswer);
assert.equal(weatherAnswer, 'It is 21C in Paris.');

const contactModel = new MockLanguageModelV4({
  doGenerate: mockValues({
    content: [
      { type: 'text', text: '{"name":"Jane Doe","email":"<email>"}' },
    ],
    finishReason: { unified: 'stop' },
    usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
    warnings: [],
  }),
});

const contact = await extractContact(
  contactModel,
  'Hi, this is Jane Doe, you can reach me at <email>.',
);
console.log('extractContact ->', contact);
assert.deepEqual(contact, { name: 'Jane Doe', email: '<email>' });

console.log('OK');
