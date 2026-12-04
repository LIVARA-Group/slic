import type { Session } from '@repo/database';
import type { Request } from 'express';

export interface AuthenticatedContext {
  accountId: string;
  session: Session;
}

export interface AuthenticatedRequest extends Request {
  auth: AuthenticatedContext;
}
