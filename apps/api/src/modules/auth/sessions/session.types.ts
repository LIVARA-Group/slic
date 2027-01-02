import type { Account, Session } from '@repo/database';
import type { Request } from 'express';

export interface SessionMetadata {
  userAgent?: string;
  ipAddress?: string;
}

export interface CreateSessionResult {
  session: Session;
  token: string;
}

export interface AuthenticatedContext {
  accountId: Account['id'];
  session: Session;
}

export interface AuthenticatedRequest extends Request {
  auth: AuthenticatedContext;
}
