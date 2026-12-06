import z from 'zod';

export const emailVerificationResponseSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  emailVerified: z.boolean(),
});

export type EmailVerificationResponse = z.infer<typeof emailVerificationResponseSchema>;

export const validateVerifyTokenResponseSchema = z.object({
  valid: z.literal(true),
});

export type ValidateVerifyTokenResponse = z.infer<typeof validateVerifyTokenResponseSchema>;
