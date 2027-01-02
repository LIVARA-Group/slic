import { type ArgumentsHost, Catch, ConflictException, HttpException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';
import { DomainError } from './domain-error.js';

export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if ('code' in error && error.code === '23505') return true;
  return 'cause' in error && isUniqueViolation(error.cause);
}

@Catch()
export class ErrorFilter extends BaseExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost) {
    if (exception instanceof DomainError) {
      const { status, code, message } = exception;
      host.switchToHttp().getResponse<Response>().status(status).json({
        statusCode: status,
        code,
        message,
      });
      return;
    }
    const mapped =
      !(exception instanceof HttpException) && isUniqueViolation(exception)
        ? new ConflictException('Already in use')
        : exception;
    super.catch(mapped, host);
  }
}
