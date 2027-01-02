import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { z } from 'zod';

// The library verifies the contents; this only rejects payloads that would crash a query.
const credentialShape = z.looseObject({
  id: z.string().min(1).max(1024),
  rawId: z.string().min(1),
  type: z.literal('public-key'),
  response: z.looseObject({ clientDataJSON: z.string().min(1) }),
});

export const passkeyRegistrationRequestSchema = z.object({
  flowId: z.uuid(),
  response: z.custom<RegistrationResponseJSON>(
    (value) => credentialShape.safeParse(value).success,
    'Invalid WebAuthn registration response',
  ),
});

export type PasskeyRegistrationRequest = z.infer<typeof passkeyRegistrationRequestSchema>;

export const passkeyAuthenticationRequestSchema = z.object({
  flowId: z.uuid(),
  response: z.custom<AuthenticationResponseJSON>(
    (value) => credentialShape.safeParse(value).success,
    'Invalid WebAuthn reauthentication response',
  ),
});

export type PasskeyAuthenticationRequest = z.infer<typeof passkeyAuthenticationRequestSchema>;

export const renamePasskeyRequestSchema = z.object({ name: z.string().trim().min(1).max(100) });

export type RenamePasskeyRequest = z.infer<typeof renamePasskeyRequestSchema>;
