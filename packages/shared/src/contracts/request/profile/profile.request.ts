import { z } from 'zod';

export const updateProfileRequestSchema = z.object({
  username: z.string().min(3).max(32),
  displayName: z.string().max(64).nullable(),
  bio: z.string().max(500).nullable(),
});

export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;

export const updateEmailRequestSchema = z.object({
  email: z.email().max(254),
});

export type UpdateEmailRequest = z.infer<typeof updateEmailRequestSchema>;
