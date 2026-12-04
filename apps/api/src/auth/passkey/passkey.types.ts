import type { RegistrationResponseJSON } from '@simplewebauthn/server';

export interface VerifyRegistrationRequest {
  flowId: string;
  response: RegistrationResponseJSON;
}
