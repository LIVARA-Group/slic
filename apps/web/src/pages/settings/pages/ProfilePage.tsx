import { Avatar, Button, Form, Input, Label, TextArea, TextField } from '@heroui/react';
import { useSettingsUser } from '../hooks/useSettingsUser';
import { Page } from '../ui/Page';
import { FormFooter, fieldClass, Panel, panelClass, Section } from '../ui/Section';

export function ProfilePage() {
  const user = useSettingsUser();

  return (
    <Page title="Profile" description="How you appear in SLIC.">
      <Section title="Photo">
        <Panel>
          <div className="flex items-center gap-4 py-5">
            <Avatar size="lg" className="size-20 text-2xl">
              <Avatar.Fallback>{user.username.charAt(0).toUpperCase()}</Avatar.Fallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Profile photo</p>
              <p className="mt-0.5 text-xs text-muted">PNG or JPG, at least 256 × 256 px.</p>
            </div>
            {/* TODO(mock): wire upload / remove */}
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline">
                Upload
              </Button>
              <Button size="sm" variant="tertiary">
                Remove
              </Button>
            </div>
          </div>
        </Panel>
      </Section>

      <Section title="Public profile">
        <Form
          key={user.username}
          className={panelClass}
          onSubmit={(event) => {
            event.preventDefault();
            const username = new FormData(event.currentTarget).get('username');
            if (typeof username !== 'string') return;

            // TODO(mock): send { username: username.trim() } to the backend.
            // Display name and bio aren't sent anywhere yet either.
          }}
        >
          <TextField name="displayName" className={fieldClass}>
            <Label>Display name</Label>
            <Input placeholder="Your name" autoComplete="name" />
          </TextField>

          <TextField name="username" defaultValue={user.username} isRequired className={fieldClass}>
            <Label>Username</Label>
            <Input autoComplete="username" />
          </TextField>

          <TextField name="bio" className={`${fieldClass} sm:items-start`}>
            <Label className="sm:pt-2">Bio</Label>
            <TextArea rows={3} placeholder="A few words about you" />
          </TextField>

          <FormFooter />
        </Form>
      </Section>
    </Page>
  );
}
