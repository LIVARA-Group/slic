import type { AuthWhoamiResponse, SessionResponse } from '@repo/shared';
import { createContext } from 'react';

export interface AuthContextValue {
  session: SessionResponse | null;
  user: AuthWhoamiResponse | null;
  isPending: boolean;
  refreshAuth: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
