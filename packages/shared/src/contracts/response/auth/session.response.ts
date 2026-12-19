import { z } from 'zod';
import { dateSchema } from '../../global.js';

export const sessionTypeSchema = z.enum(['authenticated', 'recovery']);

export const sessionSchema = z.object({
  id: z.uuid(),
  accountId: z.uuid(),
  type: sessionTypeSchema,
  userAgent: z.string().nullable(),
  ipAddress: z.string().nullable(),
  location: z
    .object({
      country: z.string().nullable(),
      countryCode: z.string().nullable(),
      city: z.string().nullable(),
    })
    .nullable(),
  passkeyId: z.uuid().nullable(),
  expiresAt: dateSchema,
  revokedAt: dateSchema.nullable(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});

export type SessionSchema = z.infer<typeof sessionSchema>;

export const sessionResponseSchema = z.object({
  authenticated: z.literal(true),
  accountId: z.uuid(),
  expiresAt: z.coerce.date(),
});

export type SessionResponse = z.infer<typeof sessionResponseSchema>;
