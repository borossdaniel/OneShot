import assert from 'node:assert';
import { MockLanguageModelV4 } from 'ai/test';
import { answerWithWeather, extractContact } from './solution.mjs';

async function testAnswerWithWeather() {
  const weatherModel = new MockLanguageModelV4({
    doGenerate: [
      {
        content: [
          {
            type: 'tool-call',
            toolCallId: 'call-1',
            toolName: 'getWeather',
            input: JSON.stringify({ city: 'Paris' }),
          },
        ],
        finishReason: { unified: 'tool-calls', raw: 'tool-calls' },
        usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      },
      {
        content: [
          {
            type: 'text',
            text: 'It is currently 21°C in Paris.',
          },
        ],
        finishReason: { unified: 'stop', raw: 'stop' },
        usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
      },
    ],
  });

  const answer = await answerWithWeather(weatherModel, 'What is the weather in Paris?');
  assert.strictEqual(answer, 'It is currently 21°C in Paris.');
  console.log('answerWithWeather OK ->', answer);
}

async function testExtractContact() {
  const contactModel = new MockLanguageModelV4({
    doGenerate: {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }),
        },
      ],
      finishReason: { unified: 'stop', raw: 'stop' },
      usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
      warnings: [],
    },
  });

  const contact = await extractContact(
    contactModel,
    'Hi, this is Jane Doe, reach me at <email>.'
  );
  assert.deepStrictEqual(contact, { name: 'Jane Doe', email: '<email>' });
  console.log('extractContact OK ->', contact);
}

await testAnswerWithWeather();
await testExtractContact();
console.log('All tests passed.');
