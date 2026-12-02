import { MockLanguageModelV4, mockValues } from 'ai/test';
import { answerWithWeather, extractContact } from './solution.mjs';

const usage = {
  inputTokens: { total: 10 },
  outputTokens: { total: 10 },
  totalTokens: { total: 20 },
};

const weatherModel = new MockLanguageModelV4({
  doGenerate: mockValues(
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
      usage,
      warnings: [],
    },
    {
      content: [
        { type: 'text', text: 'It is 21C in Paris.' },
      ],
      finishReason: { unified: 'stop', raw: 'stop' },
      usage,
      warnings: [],
    },
  ),
});

const answer = await answerWithWeather(weatherModel, "What's the weather in Paris?");
console.log('answerWithWeather ->', JSON.stringify(answer));
if (answer !== 'It is 21C in Paris.') throw new Error('unexpected answer');

const objectModel = new MockLanguageModelV4({
  doGenerate: {
    content: [
      { type: 'text', text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }) },
    ],
    finishReason: { unified: 'stop', raw: 'stop' },
    usage,
    warnings: [],
  },
});

const contact = await extractContact(objectModel, 'Hi, this is Jane Doe, reach me at <email>');
console.log('extractContact ->', contact);
if (contact.name !== 'Jane Doe' || contact.email !== '<email>') throw new Error('unexpected contact');

console.log('OK');
