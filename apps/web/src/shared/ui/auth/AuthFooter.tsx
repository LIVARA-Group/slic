import { Sparkles } from 'lucide-react';

export function AuthFooter() {
  return (
    <div className="flex items-center gap-2 text-xs text-muted">
      <Sparkles className="size-3.5" />
      <span>A quieter place for a clearer mind.</span>
    </div>
  );
}
