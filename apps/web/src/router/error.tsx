import { Button } from '@heroui/react';
import { type ErrorComponentProps, useNavigate } from '@tanstack/react-router';
import { AlertCircle } from 'lucide-react';

function isError(value: unknown): value is Error {
  return value instanceof Error;
}

function getErrorStatus(error: unknown): number | string | undefined {
  if (!isError(error)) return undefined;

  const cause: unknown = error.cause;

  if (cause && typeof cause === 'object' && 'status' in cause) {
    const status = cause.status;

    if (typeof status === 'number' || typeof status === 'string') {
      return status;
    }
  }

  return undefined;
}

function getErrorMessage(error: unknown): string {
  const status = getErrorStatus(error);

  switch (status) {
    case 401:
    case '401':
      return "You're not authorized to view this page. Please log in and try again.";

    case 403:
    case '403':
      return "You don't have permission to access this resource.";

    case 500:
    case '500':
      return "Something went wrong on our end. We're working on fixing it.";

    default:
      return isError(error)
        ? error.message || 'An unexpected error occurred.'
        : 'An unexpected error occurred.';
  }
}

export function ErrorComponent({ error, reset }: ErrorComponentProps) {
  const navigate = useNavigate();
  const status = getErrorStatus(error);

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-background p-4">
      <section className="w-full max-w-md text-center">
        <div className="mb-6 flex justify-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-danger/10 text-danger">
            <AlertCircle size={28} aria-hidden="true" />
          </div>
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Something went wrong
        </h1>

        <p className="mt-3 text-sm leading-6 text-default-500">{getErrorMessage(error)}</p>

        {status !== undefined && (
          <p className="mt-3 font-mono text-xs text-default-400">Error code: {status}</p>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button
            variant="outline"
            onPress={() => {
              reset();
            }}
          >
            Try Again
          </Button>

          <Button variant="primary" onPress={() => navigate({ to: '/' })}>
            Return Home
          </Button>
        </div>
      </section>
    </main>
  );
}
