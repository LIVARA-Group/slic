import { z } from 'zod';
import { passkeySchema } from './passkey.response.js';
import { sessionSchema } from './session.response.js';

export const activeRecoveryPhrasesResponseSchema = z.array(
  z.object({
    id: z.uuid(),
    confirmedAt: z.coerce.date().nullable(),
    usedAt: z.coerce.date().nullable(),
  }),
);

export type ActiveRecoveryPhrasesResponse = z.infer<typeof activeRecoveryPhrasesResponseSchema>;

export const accountPasskeysResponseSchema = z.object({
  items: z.array(passkeySchema),
  activePasskey: z.uuid().nullable(),
});

export type AccountPasskeysResponse = z.infer<typeof accountPasskeysResponseSchema>;

export const accountSessionsResponseSchema = z.object({
  items: z.array(sessionSchema),
  history: z.array(sessionSchema),
  currentSession: z.uuid().nullable(),
});

export type AccountSessionsResponse = z.infer<typeof accountSessionsResponseSchema>;
