import { Button, FieldError, Input, Label, TextField } from '@heroui/react';
import { type SignUpAccountRequest, signUpAccountRequestSchema } from '@repo/shared';
import { useForm } from '@tanstack/react-form';
import type { UseMutateFunction } from '@tanstack/react-query';
import { KeyRoundIcon } from 'lucide-react';

interface Props {
  mutate: UseMutateFunction<unknown, Error, SignUpAccountRequest, unknown>;
  isPending: boolean;
}

export function SignUpForm({ mutate, isPending }: Props) {
  const form = useForm({
    defaultValues: {
      username: '',
      email: '',
    } satisfies SignUpAccountRequest,

    validators: {
      onSubmit: signUpAccountRequestSchema,
    },

    onSubmit: async ({ value }) => {
      mutate(value);
    },
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <form.Field name="username">
        {(field) => (
          <TextField
            name={field.name}
            isRequired
            isInvalid={field.state.meta.errors.length > 0}
            value={field.state.value}
            onChange={field.handleChange}
          >
            <Label>Username</Label>
            <Input placeholder="johndoe" autoComplete="username" />
            <FieldError>
              {field.state.meta.errors.map((error) => error?.message ?? String(error)).join(', ')}
            </FieldError>
          </TextField>
        )}
      </form.Field>

      <form.Field name="email">
        {(field) => (
          <TextField
            name={field.name}
            type="email"
            isRequired
            isInvalid={field.state.meta.errors.length > 0}
            value={field.state.value}
            onChange={field.handleChange}
          >
            <Label>Email</Label>
            <Input placeholder="john@example.com" autoComplete="email" />
            <FieldError>
              {field.state.meta.errors.map((error) => error?.message ?? String(error)).join(', ')}
            </FieldError>
          </TextField>
        )}
      </form.Field>

      <Button type="submit" variant="primary" isPending={isPending} className="mt-2 w-full gap-2">
        <KeyRoundIcon className="size-4" />
        Register with Passkey
      </Button>
    </form>
  );
}
