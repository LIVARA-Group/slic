import type { VerifyRegistrationRequest } from '@repo/shared';
import { api } from '../api';

type TokenResponse = { token: string };

export function ApiVerifyRegistration(body: VerifyRegistrationRequest): Promise<TokenResponse> {
  return api.post<TokenResponse>('/auth/sign-up/verify', body);
}
