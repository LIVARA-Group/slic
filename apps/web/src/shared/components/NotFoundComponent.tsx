import { Button } from '@heroui/react';
import { useNavigate } from '@tanstack/react-router';

export function NotFoundComponent() {
  const navigate = useNavigate();

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <section className="w-full max-w-md text-center">
        <h1 className="text-2xl font-semibold">Page not found</h1>

        <p className="mt-3 text-sm text-default-500">
          The page you're looking for doesn't exist or has been moved.
        </p>

        <Button className="mt-8" variant="primary" onPress={() => navigate({ to: '/' })}>
          Return Home
        </Button>
      </section>
    </main>
  );
}
