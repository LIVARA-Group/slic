import { z } from 'zod';

export const signUpAccountRequestSchema = z.object({
  username: z.string().min(3).max(32),
  email: z.email().max(254),
});

export type SignUpAccountRequest = z.infer<typeof signUpAccountRequestSchema>;


export const signInAccountRequestSchema = z.object({
  username: z.string().min(3).max(32),
});

export type SignInAccountRequest = z.infer<typeof signInAccountRequestSchema>;
