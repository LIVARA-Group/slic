import { Button, Modal, Tabs } from '@heroui/react';
import { ChevronRight, Palette, Settings, ShieldCheck, UserRound } from 'lucide-react';
import { mockPasskeys, mockSessions, mockUser } from './data/mock-settings';
import { AccountTab } from './pages/AccountTab';
import { AppearanceTab } from './pages/AppearanceTab';
import { SecurityTab } from './pages/SecurityTab';
import type { SettingsDialogProps } from './types';

const tabs = [
  { id: 'account', label: 'Account', icon: UserRound },
  { id: 'security', label: 'Security', icon: ShieldCheck },
  { id: 'appearance', label: 'Appearance', icon: Palette },
] as const;

export function SettingsDialog({
  user = mockUser,
  passkeys = mockPasskeys,
  sessions = mockSessions,
  hasRecoveryPhrase = false,
  onOpen,
  onUpdateProfile,
  onVerifyEmail,
  onAddPasskey,
  onRemovePasskey,
  onRevokeSession,
  onRevokeOtherSessions,
  onRecoveryPhraseSaved,
  onDeleteAccount,
}: SettingsDialogProps) {
  return (
    <Modal>
      {/* Trigger, designed to sit inside UserMenu */}
      <Button
        variant="ghost"
        size="sm"
        onClick={onOpen}
        className={`flex w-full items-center gap-3`}
      >
        <Settings className="size-4 text-muted" />
        Settings
        <ChevronRight className="ml-auto size-3.5 text-muted" />
      </Button>

      <Modal.Backdrop variant="blur">
        <Modal.Container size="lg">
          <Modal.Dialog className="h-[min(720px,92dvh)] w-full overflow-hidden p-0 sm:max-w-[920px]">
            <Modal.Heading className="sr-only">Settings</Modal.Heading>
            <Modal.CloseTrigger />

            <Tabs
              orientation="vertical"
              defaultSelectedKey="account"
              className="h-full flex-col gap-0 md:flex-row"
            >
              <Tabs.ListContainer className="shrink-0 border-b border-separator p-3 md:w-56 md:border-b-0 md:border-r md:p-4">
                <Tabs.List aria-label="Settings sections" className="w-full flex-row md:flex-col">
                  {tabs.map((tab) => {
                    const Icon = tab.icon;

                    return (
                      <Tabs.Tab key={tab.id} id={tab.id} className="justify-start gap-2.5">
                        <Icon size={16} />
                        {tab.label}
                        <Tabs.Indicator />
                      </Tabs.Tab>
                    );
                  })}
                </Tabs.List>
              </Tabs.ListContainer>

              <Tabs.Panel id="account" className="min-h-0 flex-1 overflow-y-auto p-6 md:p-8">
                <AccountTab
                  user={user}
                  onUpdateProfile={onUpdateProfile}
                  onVerifyEmail={onVerifyEmail}
                  onDeleteAccount={onDeleteAccount}
                />
              </Tabs.Panel>

              <Tabs.Panel id="security" className="min-h-0 flex-1 overflow-y-auto p-6 md:p-8">
                <SecurityTab
                  user={user}
                  passkeys={passkeys}
                  sessions={sessions}
                  hasRecoveryPhrase={hasRecoveryPhrase}
                  onAddPasskey={onAddPasskey}
                  onRemovePasskey={onRemovePasskey}
                  onRevokeSession={onRevokeSession}
                  onRevokeOtherSessions={onRevokeOtherSessions}
                  onRecoveryPhraseSaved={onRecoveryPhraseSaved}
                />
              </Tabs.Panel>

              <Tabs.Panel id="appearance" className="min-h-0 flex-1 overflow-y-auto p-6 md:p-8">
                <AppearanceTab />
              </Tabs.Panel>
            </Tabs>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
