import { z } from 'zod';

export const tokenResponseSchema = z.object({
  token: z.string(),
});

export type TokenResponse = z.infer<typeof tokenResponseSchema>;

export const verifyRegistrationResponseSchema = z.object({
  success: z.boolean(),
});
