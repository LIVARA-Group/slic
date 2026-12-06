import { z } from 'zod';

export const validateVerifyTokenResponseSchema = z.object({
  valid: z.literal(true),
});

export type ValidateVerifyTokenResponse = z.infer<typeof validateVerifyTokenResponseSchema>;
