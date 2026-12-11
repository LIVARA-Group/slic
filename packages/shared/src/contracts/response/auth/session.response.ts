import { z } from 'zod';

export const sessionResponseSchema = z.object({
  authenticated: z.literal(true),
  accountId: z.uuid(),
  expiresAt: z.coerce.date(),
});

export type SessionResponse = z.infer<typeof sessionResponseSchema>;
