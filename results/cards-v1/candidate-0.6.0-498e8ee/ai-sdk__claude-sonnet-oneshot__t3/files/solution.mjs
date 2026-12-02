import { generateText, Output, tool, stepCountIs } from 'ai';
import { z } from 'zod';

export async function answerWithWeather(model, question) {
  const result = await generateText({
    model,
    prompt: question,
    tools: {
      getWeather: tool({
        description: 'Get the current temperature for a city',
        inputSchema: z.object({ city: z.string() }),
        execute: async ({ city }) => ({ city, tempC: 21 }),
      }),
    },
    stopWhen: stepCountIs(5),
  });

  return result.text;
}

export async function extractContact(model, text) {
  const schema = z.object({
    name: z.string(),
    email: z.string(),
  });

  const result = await generateText({
    model,
    prompt: `Extract the name and email from this text:\n\n${text}`,
    output: Output.object({ schema }),
  });

  return result.output;
}
