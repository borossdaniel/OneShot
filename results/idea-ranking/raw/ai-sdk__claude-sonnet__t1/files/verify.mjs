import { MockLanguageModelV1 } from 'ai/test';
import { answerWithWeather, extractContact } from './solution.mjs';

// --- Test 1: answerWithWeather, tool call then final text ---
let callCount = 0;
const weatherModel = new MockLanguageModelV1({
  doGenerate: async (options) => {
    callCount += 1;
    if (callCount === 1) {
      return {
        rawCall: { rawPrompt: null, rawSettings: {} },
        finishReason: 'tool-calls',
        usage: { promptTokens: 10, completionTokens: 5 },
        toolCalls: [
          {
            toolCallType: 'function',
            toolCallId: 'call_1',
            toolName: 'getWeather',
            args: JSON.stringify({ city: 'Paris' }),
          },
        ],
      };
    }
    return {
      rawCall: { rawPrompt: null, rawSettings: {} },
      finishReason: 'stop',
      usage: { promptTokens: 15, completionTokens: 8 },
      text: 'It is 21C in Paris.',
    };
  },
});

const answer = await answerWithWeather(weatherModel, 'What is the weather in Paris?');
console.log('answerWithWeather ->', JSON.stringify(answer));
if (answer !== 'It is 21C in Paris.') {
  throw new Error('answerWithWeather did not return expected final text');
}
if (callCount !== 2) {
  throw new Error(`expected 2 doGenerate calls (tool call + continuation), got ${callCount}`);
}

// --- Test 2: extractContact, structured output via generateObject ---
const contactModel = new MockLanguageModelV1({
  defaultObjectGenerationMode: 'json',
  doGenerate: async () => ({
    rawCall: { rawPrompt: null, rawSettings: {} },
    finishReason: 'stop',
    usage: { promptTokens: 10, completionTokens: 10 },
    text: JSON.stringify({ name: 'Jane Doe', email: '<email>' }),
  }),
});

const contact = await extractContact(
  contactModel,
  'Hi, my name is Jane Doe, you can reach me at <email>.'
);
console.log('extractContact ->', JSON.stringify(contact));
if (contact.name !== 'Jane Doe' || contact.email !== '<email>') {
  throw new Error('extractContact did not return expected object');
}

console.log('ALL CHECKS PASSED');
