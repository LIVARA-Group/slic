import { validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { z } from 'zod';

export const RECOVERY_PHRASE_WORD_COUNT = 12;

export const recoveryPhraseSchema = z
  .string()
  .transform((value) => value.normalize('NFKD').trim().toLowerCase().split(/\s+/).join(' '))
  .refine((phrase) => phrase.split(' ').length === RECOVERY_PHRASE_WORD_COUNT, {
    message: 'Recovery phrase must contain exactly 12 words',
  })
  .refine((phrase) => validateMnemonic(phrase, wordlist), {
    message: 'Invalid recovery phrase',
  });

export const confirmRecoveryPhraseRequestSchema = z.object({
  phrase: recoveryPhraseSchema,
});

export type ConfirmRecoveryPhraseRequest = z.infer<typeof confirmRecoveryPhraseRequestSchema>;

export const recoverAccountRequestSchema = z.object({
  username: z.string().trim().min(1).max(32),
  phrase: recoveryPhraseSchema,
});

export type RecoverAccountRequest = z.infer<typeof recoverAccountRequestSchema>;
