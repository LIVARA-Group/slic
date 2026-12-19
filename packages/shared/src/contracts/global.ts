import { z } from 'zod';

export const dateSchema = z
  .union([z.date(), z.iso.datetime()])
  .transform((value) => (value instanceof Date ? value.toISOString() : value));

export const successResponseSchema = z.object({
  success: z.boolean(),
});

export type SuccessResponse = z.infer<typeof successResponseSchema>;
