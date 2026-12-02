import { z } from 'zod';

export const UserSchema = z.object({
  email: z.string().email(),
  age: z.number().int().min(13),
  tags: z.array(z.string()).optional().default([]),
});

export function parseUser(input) {
  const result = UserSchema.safeParse(input);

  if (result.success) {
    return { ok: true, user: result.data };
  }

  const fieldErrors = z.flattenError(result.error).fieldErrors;
  const errors = Object.fromEntries(
    Object.entries(fieldErrors).map(([field, messages]) => [field, messages[0]])
  );

  return { ok: false, errors };
}
