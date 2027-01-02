export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly statusText: string,
    readonly data: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get code(): string | undefined {
    if (
      typeof this.data === 'object' &&
      this.data !== null &&
      'code' in this.data &&
      typeof this.data.code === 'string'
    ) {
      return this.data.code;
    }

    return undefined;
  }

  get requiresReauthentication(): boolean {
    return this.status === 403 && this.code === 'RECENT_AUTHENTICATION_REQUIRED';
  }
}
