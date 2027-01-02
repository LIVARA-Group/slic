import { z } from 'zod';

export const updateSettingsRequestSchema = z
  .object({
    preferences: z
      .object({
        timeZone: z
          .enum(['auto', 'Europe/Kyiv', 'Europe/Berlin', 'Europe/London', 'America/New_York'])
          .optional(),
        dateFormat: z.enum(['dmy-dot', 'mdy', 'iso']).optional(),
      })
      .strict()
      .optional(),
    notifications: z
      .record(
        z
          .string()
          .regex(/^[a-z-]+:(email|desktop|mobile)$/)
          .max(100),
        z.boolean(),
      )
      .refine((value) => Object.keys(value).length <= 100)
      .optional(),
  })
  .refine((value) => value.preferences !== undefined || value.notifications !== undefined);
export type UpdateSettingsRequest = z.infer<typeof updateSettingsRequestSchema>;
