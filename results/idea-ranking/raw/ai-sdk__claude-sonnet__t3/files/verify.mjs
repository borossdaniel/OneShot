import { MockLanguageModelV4 } from 'ai/test';
import { generateText, tool, stepCountIs } from 'ai';
import { z } from 'zod';
import { answerWithWeather, extractContact } from './solution.mjs';

// --- Test 1: answerWithWeather ---
let call = 0;
const weatherModel = new MockLanguageModelV4({
  doGenerate: async (options) => {
    call += 1;
    if (call === 1) {
      // First step: model decides to call the tool
      return {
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
      };
    }
    // Second step: model writes the final answer using the tool result
    return {
      finishReason: { unified: 'stop', raw: 'stop' },
      usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
      content: [
        { type: 'text', text: 'The weather in Paris is 21C.' },
      ],
      warnings: [],
    };
  },
});

const debugResult = await generateText({
  model: weatherModel,
  prompt: 'What is the weather in Paris?',
  tools: {
    getWeather: tool({
      description: 'Get the current weather for a city',
      inputSchema: z.object({ city: z.string() }),
      execute: async ({ city }) => {
        console.log('EXECUTE CALLED with', city);
        return { city, tempC: 21 };
      },
    }),
  },
  stopWhen: stepCountIs(5),
});
console.log('debug steps ->', debugResult.steps.length);
console.log('debug finishReason ->', debugResult.finishReason);
console.log('debug text ->', JSON.stringify(debugResult.text));
console.log('debug toolCalls ->', JSON.stringify(debugResult.toolCalls));
console.log('debug toolResults ->', JSON.stringify(debugResult.toolResults));

call = 0;
const answer = await answerWithWeather(weatherModel, 'What is the weather in Paris?');
console.log('answerWithWeather ->', JSON.stringify(answer));
console.log('call count ->', call);
if (!answer.includes('21')) throw new Error('Expected tool result to flow into final answer');
if (call !== 2) throw new Error(`Expected 2 generate steps, got ${call}`);

// --- Test 2: extractContact ---
const contactModel = new MockLanguageModelV4({
  doGenerate: async () => ({
    finishReason: { unified: 'stop', raw: 'stop' },
    usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
    content: [
      {
        type: 'text',
        text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }),
      },
    ],
    warnings: [],
  }),
});

const contact = await extractContact(contactModel, 'Hi, I am Jane Doe, reach me at <email>.');
console.log('extractContact ->', JSON.stringify(contact));
if (contact.name !== 'Jane Doe' || contact.email !== '<email>') {
  throw new Error('extractContact did not return expected object');
}

console.log('ALL CHECKS PASSED');
