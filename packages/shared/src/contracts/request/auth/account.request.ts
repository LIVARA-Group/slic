import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { z } from 'zod';

export const signUpAccountRequestSchema = z.object({
  username: z.string().min(3).max(32),
  email: z.email().max(254),
});

export type SignUpAccountRequest = z.infer<typeof signUpAccountRequestSchema>;

export const verifyRegistrationRequestSchema = z.object({
  flowId: z.uuid(),
  response: z.custom<RegistrationResponseJSON>(
    (value) => typeof value === 'object' && value !== null,
    'Invalid WebAuthn registration response',
  ),
});

export type VerifyRegistrationRequest = z.infer<typeof verifyRegistrationRequestSchema>;
