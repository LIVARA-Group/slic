import { ERROR_CODES, type ErrorCode } from '@repo/shared';

/** Business failure with a stable code that clients can branch on. */
export class DomainError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const challengeExpired = (status: 400 | 401) =>
  new DomainError(status, ERROR_CODES.challengeExpired, 'Challenge expired or invalid');
export const passkeyRejected = () =>
  new DomainError(400, ERROR_CODES.passkeyRejected, 'Passkey verification failed');
export const invalidCredentials = () =>
  new DomainError(401, ERROR_CODES.invalidCredentials, 'Invalid username or passkey');
export const invalidRecovery = () =>
  new DomainError(401, ERROR_CODES.invalidRecovery, 'Invalid username or recovery phrase');
export const passkeyNotFound = () =>
  new DomainError(404, ERROR_CODES.passkeyNotFound, 'Passkey not found');
export const lastPasskey = () =>
  new DomainError(400, ERROR_CODES.lastPasskey, 'Cannot remove the last passkey');
export const tooSoon = () =>
  new DomainError(429, ERROR_CODES.tooSoon, 'Please wait a minute before trying again');
