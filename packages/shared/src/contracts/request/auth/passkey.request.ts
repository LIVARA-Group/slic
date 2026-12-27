import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { z } from 'zod';

export const passkeyRegistrationRequestSchema = z.object({
  flowId: z.uuid(),
  response: z.custom<RegistrationResponseJSON>(
    (value) => typeof value === 'object' && value !== null && !Array.isArray(value),
    'Invalid WebAuthn registration response',
  ),
});

export type PasskeyRegistrationRequest = z.infer<typeof passkeyRegistrationRequestSchema>;

export const passkeyAuthenticationRequestSchema = z.object({
  flowId: z.uuid(),
  response: z.custom<AuthenticationResponseJSON>(
    (value) => typeof value === 'object' && value !== null && !Array.isArray(value),
    'Invalid WebAuthn reauthentication response',
  ),
});

export type PasskeyAuthenticationRequest = z.infer<typeof passkeyAuthenticationRequestSchema>;
