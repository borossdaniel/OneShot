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
      usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
      warnings: [],
    },
    {
      content: [{ type: 'text', text: 'It is 21C in Paris.' }],
      finishReason: { unified: 'stop' },
      usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
      warnings: [],
    },
  ),
});

const weatherAnswer = await answerWithWeather(weatherModel, 'What is the weather in Paris?');
console.log('answerWithWeather ->', weatherAnswer);
if (weatherAnswer !== 'It is 21C in Paris.') {
  throw new Error('answerWithWeather did not return expected final text');
}

const objectModel = new MockLanguageModelV4({
  doGenerate: async () => ({
    content: [
      {
        type: 'text',
        text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }),
      },
    ],
    finishReason: { unified: 'stop' },
    usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
    warnings: [],
  }),
});

const contact = await extractContact(
  objectModel,
  'Hi, this is Jane Doe, reach me at <email>.',
);
console.log('extractContact ->', contact);
if (contact.name !== 'Jane Doe' || contact.email !== '<email>') {
  throw new Error('extractContact did not return expected object');
}

console.log('All checks passed.');
