import type { AuthWhoamiResponse } from '@repo/shared';

export type SettingsDialogProps = {
  user: AuthWhoamiResponse;
  hasRecoveryPhrase?: boolean;
  onOpen?: () => void;
  onUpdateProfile?: (values: { username: string; email: string }) => void;
  onVerifyEmail?: () => void;
  onAddPasskey?: () => void;
  onRemovePasskey?: (id: string) => void;
  onRecoveryPhraseSaved?: (words: string[]) => void;
};
