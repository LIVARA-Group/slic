import { z } from 'zod';
import { recoveryPhraseSchema } from '../../request/index.js';

export const recoveryPhraseStatusResponseSchema = z.object({
  configured: z.boolean(),
  confirmedAt: z.coerce.date().nullable(),
});

export type RecoveryPhraseStatusResponse = z.infer<typeof recoveryPhraseStatusResponseSchema>;

export const generateRecoveryPhraseResponseSchema = z.object({
  phrase: recoveryPhraseSchema,
});

export type GenerateRecoveryPhraseResponse = z.infer<typeof generateRecoveryPhraseResponseSchema>;
