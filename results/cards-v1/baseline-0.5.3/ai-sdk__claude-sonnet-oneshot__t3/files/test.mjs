import { MockLanguageModelV4 } from 'ai/test';
import { answerWithWeather, extractContact } from './solution.mjs';

async function testAnswerWithWeather() {
  const model = new MockLanguageModelV4({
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
        warnings: [],
      },
      {
        content: [
          {
            type: 'text',
            text: 'It is 21C in Paris.',
          },
        ],
        finishReason: { unified: 'stop', raw: 'stop' },
        usage: { inputTokens: 15, outputTokens: 8, totalTokens: 23 },
        warnings: [],
      },
    ],
  });

  const answer = await answerWithWeather(model, 'What is the weather in Paris?');
  console.log('answerWithWeather ->', answer);
  if (answer !== 'It is 21C in Paris.') {
    throw new Error(`Unexpected answer: ${answer}`);
  }
}

async function testExtractContact() {
  const model = new MockLanguageModelV4({
    doGenerate: {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }),
        },
      ],
      finishReason: { unified: 'stop', raw: 'stop' },
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      warnings: [],
    },
  });

  const contact = await extractContact(
    model,
    'Hi, my name is Jane Doe and you can reach me at <email>.'
  );
  console.log('extractContact ->', contact);
  if (contact.name !== 'Jane Doe' || contact.email !== '<email>') {
    throw new Error(`Unexpected contact: ${JSON.stringify(contact)}`);
  }
}

await testAnswerWithWeather();
await testExtractContact();
console.log('All tests passed.');
