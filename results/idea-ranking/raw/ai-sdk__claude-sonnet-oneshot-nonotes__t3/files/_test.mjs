import { MockLanguageModelV4 } from 'ai/test';
import { answerWithWeather, extractContact } from './solution.mjs';

const weatherModel = new MockLanguageModelV4({
  doGenerate: [
    {
      finishReason: { unified: 'tool-calls', raw: 'tool-calls' },
      usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
      content: [
        {
          type: 'tool-call',
          toolCallId: 'call-1',
          toolName: 'getWeather',
          input: JSON.stringify({ city: 'Paris' }),
        },
      ],
      warnings: [],
    },
    {
      finishReason: { unified: 'stop', raw: 'stop' },
      usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
      content: [
        { type: 'text', text: 'It is 21C in Paris.' },
      ],
      warnings: [],
    },
  ],
});

const answer = await answerWithWeather(weatherModel, 'What is the weather in Paris?');
console.log('answerWithWeather ->', answer);

const objectModel = new MockLanguageModelV4({
  doGenerate: {
    finishReason: { unified: 'stop', raw: 'stop' },
    usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
    content: [
      { type: 'text', text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }) },
    ],
    warnings: [],
  },
});

const contact = await extractContact(objectModel, 'Hi, I am Jane Doe, reach me at <email>.');
console.log('extractContact ->', contact);
