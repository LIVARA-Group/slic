import { ShieldCheck } from 'lucide-react';

interface AuthSecurityNoticeProps {
  title?: string;
  description: string;
}

export function AuthSecurityNotice({
  title = 'Passwordless by design',
  description,
}: AuthSecurityNoticeProps) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-separator/60 bg-surface-secondary/50 p-3.5">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />

      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">{title}</span>

        <p className="text-xs leading-relaxed text-muted">{description}</p>
      </div>
    </div>
  );
}
