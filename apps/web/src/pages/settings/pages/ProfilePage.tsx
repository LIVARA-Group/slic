import { Avatar, Button, Form, Input, Label, TextArea, TextField, toast } from '@heroui/react';
import { type UpdateProfileRequest, updateProfileRequestSchema } from '@repo/shared';
import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/api/api';
import { authWhoamiQueryOptions } from '@/features/auth/api/auth';
import { queryClient } from '@/shared/lib/query-client';
import { AvatarEditorDialog } from '@/features/profile/AvatarEditorDialog';
import { useSettingsUser } from '../hooks/useSettingsUser';
import { useUpdateProfileMutation } from '@/features/profile/api/update-profile.mutation';
import { useUploadAvatarMutation } from '@/features/profile/api/upload-avatar.mutation';
import { Page } from '../ui/Page';
import { FormFooter, fieldClass, Panel, panelClass, Section } from '../ui/Section';

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

const ACCEPTED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export function ProfilePage() {
  const user = useSettingsUser();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarToEdit, setAvatarToEdit] = useState<File | null>(null);
  const [pendingAvatar, setPendingAvatar] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingAvatar) {
      setAvatarPreview(null);
      return undefined;
    }

    const url = URL.createObjectURL(pendingAvatar);

    setAvatarPreview(url);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pendingAvatar]);
  const uploadAvatar = useUploadAvatarMutation();
  const updateProfile = useUpdateProfileMutation();
  const removeAvatar = useMutation({
    mutationFn: () => api.delete('/profile/avatar'),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authWhoamiQueryOptions.queryKey });
      toast.success('Profile picture removed.');
    },
    onError: () => toast.danger('Could not remove the profile picture.'),
  });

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

      if (pendingAvatar) {
        await uploadAvatar.mutateAsync(pendingAvatar);
        setPendingAvatar(null);
      }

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

    setAvatarToEdit(file);
  };

  const handleAvatarSave = async (file: File): Promise<void> => {
    setPendingAvatar(file);
    setAvatarToEdit(null);
  };

  return (
    <Page title="Profile" description="How you appear in SLIC.">
      <Section title="Photo">
        <Panel>
          <div className="flex items-center gap-4 py-5">
            <Avatar size="lg" className="size-20 text-2xl">
              {avatarPreview ? (
                <Avatar.Image alt="Profile picture" src={avatarPreview} />
              ) : user.imageUrl ? (
                <Avatar.Image alt="Profile picture" src={user.imageUrl} />
              ) : null}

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
            {user.imageUrl && !pendingAvatar && (
              <Button
                size="sm"
                variant="tertiary"
                isDisabled={removeAvatar.isPending || uploadAvatar.isPending}
                isPending={removeAvatar.isPending}
                onPress={() => removeAvatar.mutate()}
              >
                Remove
              </Button>
            )}
          </div>
        </Panel>
        {pendingAvatar && (
          <p className="mt-1 text-xs text-warning">New profile picture — not saved yet.</p>
        )}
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
                isDirty={isDirty || pendingAvatar !== null}
                canSubmit={canSubmit}
                isSubmitting={isSubmitting || updateProfile.isPending || uploadAvatar.isPending}
                onReset={() => {
                  form.reset();
                  setPendingAvatar(null);
                }}
              />
            )}
          </form.Subscribe>
        </Form>
      </Section>

      {avatarToEdit && (
        <AvatarEditorDialog
          file={avatarToEdit}
          onCancel={() => setAvatarToEdit(null)}
          onSave={handleAvatarSave}
        />
      )}
    </Page>
  );
}
