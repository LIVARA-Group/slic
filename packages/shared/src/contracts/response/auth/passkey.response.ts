import type {
  AuthenticatorTransport,
  CredentialDeviceType,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/server';
import { z } from 'zod';

const AUTHENTICATOR_TRANSPORTS = [
  'ble',
  'hybrid',
  'internal',
  'nfc',
  'usb',
] as const satisfies readonly AuthenticatorTransport[];

export const passkeyRegistrationOptionsSchema = z.custom<PublicKeyCredentialCreationOptionsJSON>(
  (value) => typeof value === 'object' && value !== null,
  'Invalid WebAuthn registration options',
);

export const passkeyAuthenticationOptionsSchema = z.custom<PublicKeyCredentialRequestOptionsJSON>(
  (value) => typeof value === 'object' && value !== null,
  'Invalid WebAuthn authentication options',
);

export const passkeySchema = z.object({
  id: z.uuid(),
  accountId: z.uuid(),
  credentialId: z.string(),
  counter: z.number(),
  transports: z.array(z.enum(AUTHENTICATOR_TRANSPORTS)),
  deviceType: z.custom<CredentialDeviceType>().nullable(),
  backedUp: z.boolean(),
  name: z.string().nullable(),
  lastUsedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type PasskeySchema = z.infer<typeof passkeySchema>;

export const tokenResponseSchema = z.object({
  token: z.string(),
});

export type TokenResponse = z.infer<typeof tokenResponseSchema>;

export const passkeyRegistrationResponseSchema = z.object({
  flowId: z.uuid(),
  options: passkeyRegistrationOptionsSchema,
});

export type PasskeyRegistrationResponse = z.infer<typeof passkeyRegistrationResponseSchema>;

export const passkeyAuthenticationResponseSchema = z.object({
  flowId: z.uuid(),
  options: passkeyAuthenticationOptionsSchema,
});

export type PasskeyAuthenticationResponse = z.infer<typeof passkeyAuthenticationResponseSchema>;
