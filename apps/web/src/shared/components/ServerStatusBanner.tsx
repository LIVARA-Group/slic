import { useQuery } from '@tanstack/react-query';
import { statusQuery } from '@/api/queries/status';

export function ServerStatusBanner() {
  const { isError } = useQuery(statusQuery);

  if (!isError) {
    return null;
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed inset-x-0 top-0 z-100 flex items-center justify-center gap-2 bg-danger px-4 py-3 text-sm font-medium text-white shadow-lg"
    >
      <span className="size-2 animate-pulse rounded-full bg-white" />

      <span>Server is unavailable. We are trying to reconnect...</span>
    </div>
  );
}
