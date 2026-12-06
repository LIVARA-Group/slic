import { Button, FieldError, Input, Label, TextField } from '@heroui/react';
import { type SignInAccountRequest, signInAccountRequestSchema } from '@repo/shared';
import { useForm } from '@tanstack/react-form';
import type { UseMutateFunction } from '@tanstack/react-query';
import { KeyRoundIcon } from 'lucide-react';

interface Props {
  mutate: UseMutateFunction<unknown, Error, SignInAccountRequest>;
  isPending: boolean;
}

export function SignInForm({ mutate, isPending }: Props) {
  const form = useForm({
    defaultValues: {
      username: '',
    } satisfies SignInAccountRequest,

    validators: {
      onSubmit: signInAccountRequestSchema,
    },

    onSubmit: async ({ value }) => {
      mutate(value);
    },
  });

  function getErrorMessage(error: unknown): string {
    if (typeof error === 'string') return error;

    if (
      typeof error === 'object' &&
      error !== null &&
      'message' in error &&
      typeof error.message === 'string'
    ) {
      return error.message;
    }

    return 'Invalid value';
  }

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
              {field.state.meta.errors.map(getErrorMessage).join(', ')}
            </FieldError>
          </TextField>
        )}
      </form.Field>

      <Button
        type="submit"
        variant="primary"
        isPending={isPending}
        className="mt-2 w-full gap-2"
      >
        <KeyRoundIcon className="size-4" />
        Sign in with Passkey
      </Button>
    </form>
  );
}
