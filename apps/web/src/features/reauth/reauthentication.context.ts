import { createContext, useContext } from 'react';

export interface ReauthenticationContextValue {
  request: () => Promise<void>;
}

export const ReauthenticationContext = createContext<ReauthenticationContextValue | null>(null);

export function useReauthentication() {
  const context = useContext(ReauthenticationContext);

  if (!context) {
    throw new Error('useReauthentication must be used within ReauthenticationProvider');
  }

  return context;
}
