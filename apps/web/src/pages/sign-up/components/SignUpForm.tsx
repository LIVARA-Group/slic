import { Button, FieldError, Input, Label, TextField } from '@heroui/react';
import { type SignUpAccountRequest, signUpAccountRequestSchema } from '@repo/shared';
import { useForm } from '@tanstack/react-form';
import type { UseMutateFunction } from '@tanstack/react-query';
import { ArrowRight, Fingerprint } from 'lucide-react';

interface Props {
  mutate: UseMutateFunction<unknown, Error, SignUpAccountRequest>;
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
      className="flex flex-col gap-5"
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
            <Input
              placeholder="johndoe"
              autoComplete="username"
              className="h-11"
            />
            <FieldError>
              {field.state.meta.errors.map(getErrorMessage).join(', ')}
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
            <Label>Email address</Label>
            <Input
              placeholder="you@example.com"
              autoComplete="email"
              className="h-11"
            />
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
        className="mt-1 h-12 w-full gap-2 font-medium"
      >
        <Fingerprint className="size-5" />
        Create account with passkey
        <ArrowRight className="ml-auto size-4" />
      </Button>
    </form>
  );
}
