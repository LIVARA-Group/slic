import { z } from 'zod';

export const passkeySchema = z.object({
  id: z.uuid(),
  accountId: z.uuid(),
  credentialId: z.string(),
  counter: z.number(),
  transports: z.array(z.string()),
  deviceType: z.string().nullable(),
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
