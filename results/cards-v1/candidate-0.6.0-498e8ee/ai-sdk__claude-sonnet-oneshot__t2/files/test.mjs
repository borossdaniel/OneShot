import assert from 'node:assert';
import { MockLanguageModelV4, mockValues } from 'ai/test';
import { answerWithWeather, extractContact } from './solution.mjs';

async function testWeather() {
  const model = new MockLanguageModelV4({
    doGenerate: mockValues(
      {
        content: [
          {
            type: 'tool-call',
            toolCallId: '1',
            toolName: 'getWeather',
            input: JSON.stringify({ city: 'Paris' }),
          },
        ],
        finishReason: { unified: 'tool-calls' },
        usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
        warnings: [],
      },
      {
        content: [{ type: 'text', text: 'It is 21C in Paris today.' }],
        finishReason: { unified: 'stop' },
        usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
        warnings: [],
      },
    ),
  });

  const answer = await answerWithWeather(model, 'What is the weather in Paris?');
  assert.strictEqual(typeof answer, 'string');
  assert.ok(answer.length > 0);
  console.log('answerWithWeather ->', answer);
}

async function testExtract() {
  const model = new MockLanguageModelV4({
    doGenerate: mockValues({
      content: [
        {
          type: 'text',
          text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }),
        },
      ],
      finishReason: { unified: 'stop' },
      usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
      warnings: [],
    }),
  });

  const contact = await extractContact(
    model,
    'Hi, this is Jane Doe, reach me at <email>.',
  );
  assert.strictEqual(contact.name, 'Jane Doe');
  assert.strictEqual(contact.email, '<email>');
  console.log('extractContact ->', contact);
}

await testWeather();
await testExtract();
console.log('All tests passed.');
