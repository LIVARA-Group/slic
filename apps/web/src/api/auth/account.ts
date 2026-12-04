import type { SignUpAccountRequest, SignUpAccountResponse } from '@repo/shared';
import { api } from '@/api/api';

export function ApiSignUpAccount(values: SignUpAccountRequest): Promise<SignUpAccountResponse> {
  return api.post<SignUpAccountResponse>('/auth/sign-up', values);
}
