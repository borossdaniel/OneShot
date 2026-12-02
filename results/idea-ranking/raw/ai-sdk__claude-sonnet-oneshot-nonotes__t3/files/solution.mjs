import { generateText, generateObject, tool, isStepCount } from 'ai';
import { z } from 'zod';

export async function answerWithWeather(model, question) {
  const getWeather = tool({
    description: 'Get the current weather for a city',
    inputSchema: z.object({ city: z.string() }),
    execute: async ({ city }) => ({ city, tempC: 21 }),
  });

  const result = await generateText({
    model,
    tools: { getWeather },
    stopWhen: isStepCount(5),
    prompt: question,
  });

  return result.text;
}

export async function extractContact(model, text) {
  const result = await generateObject({
    model,
    schema: z.object({
      name: z.string(),
      email: z.string(),
    }),
    prompt: `Extract the contact's name and email from this text:\n\n${text}`,
  });

  return result.object;
}
