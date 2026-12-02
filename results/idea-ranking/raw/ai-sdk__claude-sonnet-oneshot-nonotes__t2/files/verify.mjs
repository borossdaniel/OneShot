import { MockLanguageModelV4 } from 'ai/test';
import { answerWithWeather, extractContact } from './solution.mjs';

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
      usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
    },
    {
      content: [
        { type: 'text', text: 'It is currently 21°C in Paris.' },
      ],
      finishReason: { unified: 'stop', raw: 'stop' },
      usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
    },
  ],
});

const answer = await answerWithWeather(weatherModel, 'What is the weather in Paris?');
console.log('answerWithWeather ->', JSON.stringify(answer));
if (!answer.includes('21')) throw new Error('expected tool result to flow into final answer');

const contactModel = new MockLanguageModelV4({
  doGenerate: {
    content: [
      {
        type: 'text',
        text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }),
      },
    ],
    finishReason: { unified: 'stop', raw: 'stop' },
    usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
    warnings: [],
  },
});

const contact = await extractContact(contactModel, 'Contact Jane Doe at <email> for details.');
console.log('extractContact ->', JSON.stringify(contact));
if (contact.name !== 'Jane Doe' || contact.email !== '<email>') {
  throw new Error('extractContact did not return the expected object');
}

console.log('OK');
