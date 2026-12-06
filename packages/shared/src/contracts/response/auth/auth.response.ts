import { z } from 'zod';

export const authWhoamiResponseSchema = z.object({
  id: z.uuid(),
  username: z.string(),
  email: z.email(),
  emailVerified: z.boolean(),
});

export type AuthWhoamiResponse = z.infer<typeof authWhoamiResponseSchema>;
