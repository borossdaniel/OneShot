import { MockLanguageModelV4, mockValues } from 'ai/test';
import { answerWithWeather, extractContact } from './solution.mjs';

// Test 1: answerWithWeather - model calls tool then returns final answer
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
      finishReason: { unified: 'tool-calls' },
      usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
      warnings: [],
    },
    {
      content: [{ type: 'text', text: 'The weather in Paris is 21C.' }],
      finishReason: { unified: 'stop' },
      usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } },
      warnings: [],
    }
  ),
});

const answer = await answerWithWeather(weatherModel, "What's the weather in Paris?");
console.log('answerWithWeather result:', answer);
if (answer !== 'The weather in Paris is 21C.') throw new Error('Test 1 failed');

// Test 2: extractContact - structured output
const contactModel = new MockLanguageModelV4({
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

const contact = await extractContact(contactModel, 'Hi, my name is Jane Doe, reach me at <email>.');
console.log('extractContact result:', contact);
if (contact.name !== 'Jane Doe' || contact.email !== '<email>') throw new Error('Test 2 failed');

console.log('ALL TESTS PASSED');
