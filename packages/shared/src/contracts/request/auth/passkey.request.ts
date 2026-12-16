import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { z } from 'zod';

export const verifyRegistrationRequestSchema = z.object({
  flowId: z.uuid(),
  response: z.custom<RegistrationResponseJSON>(
    (value) => typeof value === 'object' && value !== null,
    'Invalid WebAuthn registration response',
  ),
});

export type VerifyRegistrationRequest = z.infer<typeof verifyRegistrationRequestSchema>;

export const verifyAuthenticationRequestSchema = z.object({
  flowId: z.uuid(),
  response: z.custom<AuthenticationResponseJSON>(
    (value) => typeof value === 'object' && value !== null,
    'Invalid WebAuthn authentication response',
  ),
});

export type VerifyAuthenticationRequest = z.infer<typeof verifyAuthenticationRequestSchema>;

export const reAuthenticationRequestSchema = z.object({
  flowId: z.uuid(),
  response: z.custom<AuthenticationResponseJSON>(
    (value) => typeof value === 'object' && value !== null,
    'Invalid WebAuthn reauthentication response',
  ),
});

export type ReAuthenticationRequest = z.infer<typeof reAuthenticationRequestSchema>;
