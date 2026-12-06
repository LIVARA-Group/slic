import {
  Button,
  FieldError,
  Input,
  Label,
  TextField,
} from '@heroui/react';
import {
  type SignInAccountRequest,
  signInAccountRequestSchema,
} from '@repo/shared';
import { useForm } from '@tanstack/react-form';
import { ArrowRight, Fingerprint } from 'lucide-react';
import { useSignInMutation } from '../mutations/sign-in.mutation';

export function SignInForm() {
  const { mutate, isPending } = useSignInMutation();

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
              placeholder="Enter your username"
              autoComplete="username"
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
        className="h-12 w-full gap-2 font-medium"
      >
        <Fingerprint className="size-5" />
        Continue with passkey
        <ArrowRight className="ml-auto size-4" />
      </Button>
    </form>
  );
}
