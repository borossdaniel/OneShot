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
      finishReason: { unified: 'tool-calls' },
      usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
      warnings: [],
    },
    {
      content: [
        { type: 'text', text: 'It is 21C in Paris right now.' },
      ],
      finishReason: { unified: 'stop' },
      usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
      warnings: [],
    },
  ],
});

const weatherAnswer = await answerWithWeather(weatherModel, 'What is the weather in Paris?');
console.log('answerWithWeather ->', JSON.stringify(weatherAnswer));
if (!weatherAnswer.includes('21')) {
  throw new Error('Expected weather answer to mention the temperature from the tool result');
}

const contactModel = new MockLanguageModelV4({
  doGenerate: {
    content: [
      { type: 'text', text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }) },
    ],
    finishReason: { unified: 'stop' },
    usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
    warnings: [],
  },
});

const contact = await extractContact(contactModel, 'Hi, I am Jane Doe, reach me at <email>.');
console.log('extractContact ->', JSON.stringify(contact));
if (contact.name !== 'Jane Doe' || contact.email !== '<email>') {
  throw new Error('Expected extracted contact to match mock output');
}

console.log('OK: both functions behave as expected against mock models.');
