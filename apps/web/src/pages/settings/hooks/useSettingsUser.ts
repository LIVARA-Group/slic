import { useAuth } from '@/features/auth/useAuth';

/**
 * The signed-in user, for anything rendered inside <SettingsLayout>.
 * The layout waits for useAuth() and the route is behind requireAuth,
 * so a missing user here is a bug, not a state to render.
 */
export function useSettingsUser() {
  const { user } = useAuth();

  if (!user) {
    throw new Error('useSettingsUser() was used outside an authenticated settings page.');
  }

  return user;
}
