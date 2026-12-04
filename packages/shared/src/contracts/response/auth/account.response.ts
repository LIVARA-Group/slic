import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/server';
import { z } from 'zod';

export const signUpAccountResponseSchema = z.object({
  flowId: z.uuid(),
  options: z.custom<PublicKeyCredentialCreationOptionsJSON>(
    (value) => typeof value === 'object' && value !== null,
  ),
});

export type SignUpAccountResponse = z.infer<typeof signUpAccountResponseSchema>;
