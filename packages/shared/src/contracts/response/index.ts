import z from 'zod';

export * from './auth/account.response.js';
export * from './auth/auth.response.js';
export * from './auth/email-verification.response.js';
export * from './auth/passkey.response.js';
export * from './auth/session.response.js';
export * from './status/status.contract.js';

export const successResponseSchema = z.object({
  success: z.boolean(),
});

export type SuccessResponse = z.infer<typeof successResponseSchema>;
