import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/server';
import { z } from 'zod';

export const signUpAccountResponseSchema = z.object({
  flowId: z.uuid(),
  options: z.custom<PublicKeyCredentialCreationOptionsJSON>(
    (value) => typeof value === 'object' && value !== null,
  ),
});

export type SignUpAccountResponse = z.infer<typeof signUpAccountResponseSchema>;

export const signInAccountResponseSchema = z.object({
  flowId: z.uuid(),
  options: z.custom<PublicKeyCredentialRequestOptionsJSON>(
    (value) => typeof value === 'object' && value !== null,
    'Invalid WebAuthn authentication options',
  ),
});

export type SignInAccountResponse = z.infer<typeof signInAccountResponseSchema>;
