import { z } from 'zod';

export const authWhoamiResponseSchema = z.object({
  id: z.uuid(),
  username: z.string(),
  email: z.email(),
  emailVerified: z.boolean(),
  displayName: z.string().max(64).nullable(),
  bio: z.string().max(500).nullable(),
  imageUrl: z.string().nullable(),
  createdAt: z.coerce.date(),
});

export type AuthWhoamiResponse = z.infer<typeof authWhoamiResponseSchema>;
