import { Button, Modal } from '@heroui/react';
import { ChevronLeft, ChevronRight, Settings } from 'lucide-react';
import { useState } from 'react';
import { SettingsNav } from './components/SettingsNav';
import { AboutTab } from './components/tabs/AboutTab';
import { AccountTab } from './components/tabs/AccountTab';
import { AppearanceTab } from './components/tabs/AppearanceTab';
import { DangerTab } from './components/tabs/DangerTab';
import { DataTab } from './components/tabs/DataTab';
import { NotificationsTab } from './components/tabs/NotificationsTab';
import { PasskeysTab } from './components/tabs/PasskeysTab';
import { PreferencesTab } from './components/tabs/PreferencesTab';
import { PrivacyTab } from './components/tabs/PrivacyTab';
import { ProfileTab } from './components/tabs/ProfileTab';
import { RecoveryTab } from './components/tabs/RecoveryTab';
import { SecurityTab } from './components/tabs/SecurityTab';
import { SessionsTab } from './components/tabs/SessionsTab';
import { DEFAULT_TAB, type TabId } from './lib/nav';
import type { SettingsDialogProps } from './types';

export function SettingsDialog({
  user,
  hasRecoveryPhrase = false,
  onOpen,
  onUpdateProfile,
  onVerifyEmail,
  onAddPasskey,
  onRemovePasskey,
  onRecoveryPhraseSaved,
}: SettingsDialogProps) {
  const [active, setActive] = useState<TabId>(DEFAULT_TAB);
  // Below md the dialog is a two-step flow: menu first, then the chosen tab.
  const [view, setView] = useState<'menu' | 'tab'>('menu');

  function select(id: TabId) {
    setActive(id);
    setView('tab');
  }

  function renderTab() {
    switch (active) {
      case 'profile':
        return <ProfileTab user={user} onUpdateProfile={onUpdateProfile} />;
      case 'account':
        return (
          <AccountTab
            user={user}
            onUpdateProfile={onUpdateProfile}
            onVerifyEmail={onVerifyEmail}
          />
        );
      case 'security':
        return (
          <SecurityTab user={user} hasRecoveryPhrase={hasRecoveryPhrase} onNavigate={select} />
        );
      case 'passkeys':
        return <PasskeysTab onAddPasskey={onAddPasskey} onRemovePasskey={onRemovePasskey} />;
      case 'sessions':
        return <SessionsTab />;
      case 'recovery':
        return (
          <RecoveryTab
            user={user}
            hasRecoveryPhrase={hasRecoveryPhrase}
            onRecoveryPhraseSaved={onRecoveryPhraseSaved}
          />
        );
      case 'appearance':
        return <AppearanceTab />;
      case 'preferences':
        return <PreferencesTab />;
      case 'notifications':
        return <NotificationsTab />;
      case 'data':
        return <DataTab />;
      case 'privacy':
        return <PrivacyTab />;
      case 'about':
        return <AboutTab />;
      case 'danger':
        return <DangerTab />;
    }
  }

  return (
    <Modal>
      {/* Trigger, designed to sit inside UserMenu */}
      <Button
        variant="ghost"
        size="sm"
        onPress={() => {
          setView('menu');
          onOpen?.();
        }}
        className="flex w-full items-center gap-3"
      >
        <Settings className="size-4 text-muted" />
        Settings
        <ChevronRight className="ml-auto size-3.5 text-muted" />
      </Button>

      <Modal.Backdrop variant="blur">
        <Modal.Container size="lg">
          <Modal.Dialog className="h-[min(760px,92dvh)] w-full overflow-hidden p-0 sm:max-w-230">
            <Modal.Heading className="sr-only">Settings</Modal.Heading>
            <Modal.CloseTrigger />

            <div className="flex h-full flex-col md:flex-row">
              <SettingsNav
                user={user}
                active={active}
                onSelect={select}
                className={view === 'menu' ? 'flex' : 'hidden md:flex'}
              />

              <div
                className={`min-h-0 flex-1 flex-col ${view === 'tab' ? 'flex' : 'hidden md:flex'}`}
              >
                <div className="flex shrink-0 items-center border-b border-separator py-2 pl-2 pr-14 md:hidden">
                  <Button variant="ghost" size="sm" onPress={() => setView('menu')}>
                    <ChevronLeft size={16} />
                    Settings
                  </Button>
                </div>

                {/* key resets scroll position when switching tabs */}
                <div key={active} className="min-h-0 flex-1 overflow-y-auto p-5 md:p-10">
                  {renderTab()}
                </div>
              </div>
            </div>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
