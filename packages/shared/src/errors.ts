/** Stable API error codes, shared by the API and the web client. */
export const ERROR_CODES = {
  challengeExpired: 'CHALLENGE_EXPIRED',
  passkeyRejected: 'PASSKEY_REJECTED',
  invalidCredentials: 'INVALID_CREDENTIALS',
  invalidRecovery: 'INVALID_RECOVERY',
  passkeyNotFound: 'PASSKEY_NOT_FOUND',
  lastPasskey: 'LAST_PASSKEY',
  tooSoon: 'TOO_SOON',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
