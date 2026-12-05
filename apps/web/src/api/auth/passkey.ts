import { type VerifyRegistrationRequest, verifyRegistrationResponseSchema } from '@repo/shared';
import { api } from '../api';

export function ApiVerifyRegistration(body: VerifyRegistrationRequest) {
  return api.postValidated('/auth/sign-up/verify', body, verifyRegistrationResponseSchema);
}
