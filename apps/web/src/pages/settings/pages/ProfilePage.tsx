import { Avatar, Button, Form, Input, Label, TextArea, TextField, toast } from '@heroui/react';
import { useRef, useState } from 'react';
import { AvatarEditorDialog } from '../components/AvatarEditorDialog';
import { useSettingsUser } from '../hooks/useSettingsUser';
import { useUploadAvatarMutation } from '../mutations/profile/upload-avatar.mutation';
import { Page } from '../ui/Page';
import { FormFooter, fieldClass, Panel, panelClass, Section } from '../ui/Section';

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

const ACCEPTED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export function ProfilePage() {
  const user = useSettingsUser();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedAvatar, setSelectedAvatar] = useState<File | null>(null);

  const uploadAvatar = useUploadAvatarMutation();

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    // Allow selecting the same file again.
    event.target.value = '';

    if (!file) return;

    if (!ACCEPTED_AVATAR_TYPES.includes(file.type)) {
      toast.danger('Unsupported image format.', {
        description: 'Choose a PNG, JPG, or WebP image.',
      });
      return;
    }

    if (file.size > MAX_AVATAR_SIZE) {
      toast.danger('Image is too large.', {
        description: 'Maximum file size is 5 MB.',
      });
      return;
    }

    setSelectedAvatar(file);
  };

  const handleAvatarSave = async (file: File) => {
    try {
      await uploadAvatar.mutateAsync(file);
      setSelectedAvatar(null);
    } catch {
      // The mutation already displays the error toast.
      // Keep the editor open so the user can retry.
    }
  };

  return (
    <Page title="Profile" description="How you appear in SLIC.">
      <Section title="Photo">
        <Panel>
          <div className="flex items-center gap-4 py-5">
            <Avatar size="lg" className="size-20 text-2xl">
              {user.imageUrl && <Avatar.Image alt="Profile picture" src={user.imageUrl} />}
              <Avatar.Fallback>{user.username.charAt(0).toUpperCase()}</Avatar.Fallback>
            </Avatar>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Profile picture</p>
              <p className="mt-0.5 text-xs text-muted">
                PNG, JPG or WebP. Maximum file size: 5 MB.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={handleAvatarChange}
              disabled={uploadAvatar.isPending}
            />

            <Button
              size="sm"
              variant="outline"
              isDisabled={uploadAvatar.isPending}
              onPress={() => fileInputRef.current?.click()}
            >
              Upload
            </Button>
          </div>
        </Panel>
      </Section>

      <Section title="Public profile">
        <Form
          className={panelClass}
          onSubmit={(event) => {
            event.preventDefault();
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

      {selectedAvatar && (
        <AvatarEditorDialog
          file={selectedAvatar}
          onCancel={() => setSelectedAvatar(null)}
          onSave={handleAvatarSave}
        />
      )}
    </Page>
  );
}
