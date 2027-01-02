import { z } from 'zod';

export const signUpAccountRequestSchema = z.object({
  username: z.string().min(3).max(32),
  email: z.email().max(254),
});

export type SignUpAccountRequest = z.infer<typeof signUpAccountRequestSchema>;

export const signInAccountRequestSchema = z.object({
  username: z.string().trim(),
});

export type SignInAccountRequest = z.infer<typeof signInAccountRequestSchema>;

/** API also accepts an omitted username to start discoverable passkey authentication. */
export const signInAccountApiRequestSchema = z.object({
  username: z.string().trim().optional(),
});

export type SignInAccountApiRequest = z.infer<typeof signInAccountApiRequestSchema>;
