import { Avatar, Button, Form, Input, Label, TextArea, TextField, toast } from '@heroui/react';
import { type UpdateProfileRequest, updateProfileRequestSchema } from '@repo/shared';
import { useForm } from '@tanstack/react-form';
import { useRef, useState } from 'react';
import { AvatarEditorDialog } from '../components/AvatarEditorDialog';
import { useSettingsUser } from '../hooks/useSettingsUser';
import { useUpdateProfileMutation } from '../mutations/profile/update-profile.mutation';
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
  const updateProfile = useUpdateProfileMutation();

  const form = useForm({
    defaultValues: {
      username: user.username,
      displayName: user.displayName ?? '',
      bio: user.bio ?? '',
    },

    onSubmit: async ({ value, formApi }) => {
      const payload: UpdateProfileRequest = {
        username: value.username.trim(),
        displayName: value.displayName.trim() || null,
        bio: value.bio.trim() || null,
      };

      const validatedPayload = updateProfileRequestSchema.parse(payload);

      await updateProfile.mutateAsync(validatedPayload);

      formApi.reset(value);
    },
  });

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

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
            event.stopPropagation();
            void form.handleSubmit();
          }}
        >
          <form.Field name="username">
            {(field) => (
              <TextField name={field.name} className={fieldClass}>
                <Label>Username</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">
                    @
                  </span>
                  <Input
                    className="pl-7"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value.replace(/^@+/, ''))}
                    placeholder="username"
                    autoComplete="username"
                  />
                </div>
              </TextField>
            )}
          </form.Field>

          <form.Field name="displayName">
            {(field) => (
              <TextField name={field.name} className={fieldClass}>
                <Label>Display name</Label>
                <Input
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                />
              </TextField>
            )}
          </form.Field>

          <form.Field name="bio">
            {(field) => (
              <TextField name={field.name} className={`${fieldClass} sm:items-start`}>
                <Label className="sm:pt-2">Bio</Label>
                <TextArea
                  rows={3}
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="A few words about you"
                />
              </TextField>
            )}
          </form.Field>

          <form.Subscribe
            selector={(state) => ({
              isDirty: state.isDirty,
              canSubmit: state.canSubmit,
              isSubmitting: state.isSubmitting,
            })}
          >
            {({ isDirty, canSubmit, isSubmitting }) => (
              <FormFooter
                isDirty={isDirty}
                canSubmit={canSubmit}
                isSubmitting={isSubmitting || updateProfile.isPending}
                onReset={() => form.reset()}
              />
            )}
          </form.Subscribe>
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
