export type SettingsUser = {
  username: string;
  email: string;
  emailVerified: boolean;
  avatarUrl?: string;
};

export type SettingsPasskey = {
  id: string;
  name: string;
  detail: string;
  added: string;
  current?: boolean;
};

export type SettingsSession = {
  id: string;
  name: string;
  location: string;
  lastActive: string;
  device: 'desktop' | 'laptop' | 'mobile';
  current?: boolean;
};

export type SettingsDialogProps = {
  user?: SettingsUser;
  passkeys?: SettingsPasskey[];
  sessions?: SettingsSession[];
  hasRecoveryPhrase?: boolean;
  onOpen?: () => void;
  onUpdateProfile?: (values: { username: string; email: string }) => void;
  onVerifyEmail?: () => void;
  onAddPasskey?: () => void;
  onRemovePasskey?: (id: string) => void;
  onRevokeSession?: (id: string) => void;
  onRevokeOtherSessions?: () => void;
  onRecoveryPhraseSaved?: (words: string[]) => void;
  onDeleteAccount?: () => void;
};
