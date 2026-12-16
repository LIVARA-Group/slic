import type { AuthWhoamiResponse } from '@repo/shared';

export type SettingsDialogProps = {
  user: AuthWhoamiResponse;
  hasRecoveryPhrase?: boolean;
  onOpen?: () => void;
  onUpdateProfile?: (values: { username: string; email: string }) => void;
  onVerifyEmail?: () => void;
  onAddPasskey?: () => void;
  onRemovePasskey?: (id: string) => void;
  onRevokeSession?: (id: string) => void;
  onRevokeOtherSessions?: () => void;
  onRecoveryPhraseSaved?: (words: string[]) => void;
};
