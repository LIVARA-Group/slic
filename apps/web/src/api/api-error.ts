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
}
