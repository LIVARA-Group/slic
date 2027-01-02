import { Navigate } from '@tanstack/react-router';
import { useIsDesktop } from './hooks/useIsDesktop';

/**
 * /settings itself. On mobile it is the menu (rendered by the layout, so nothing here).
 * On desktop the sidebar is always visible, so open the first page instead of an empty panel.
 */
export function SettingsIndex() {
  const isDesktop = useIsDesktop();

  return isDesktop ? <Navigate to="/settings/profile" replace /> : null;
}
