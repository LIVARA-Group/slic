import { type SignUpAccountRequest, signUpAccountResponseSchema } from '@repo/shared';
import { api } from '@/api/api';

export function ApiSignUpAccount(values: SignUpAccountRequest) {
  return api.postValidated('/auth/sign-up', values, signUpAccountResponseSchema);
}
