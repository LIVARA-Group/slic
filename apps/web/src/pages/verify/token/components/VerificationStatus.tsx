import { Separator } from '@heroui/react';
import type { VerificationStatusType } from '../lib/verification-status';
import { getVerificationStatus } from '../lib/verification-status';

interface VerificationStatusProps {
  status: VerificationStatusType;
  errorMessage?: string;
}

export function VerificationStatus({
  status,
  errorMessage,
}: VerificationStatusProps) {
  const content = getVerificationStatus(status, errorMessage);

  const StatusIcon = content.icon;
  const InfoIcon = content.infoIcon;

  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <div
        className={`flex size-16 items-center justify-center rounded-2xl ${content.iconClass}`}
      >
        <StatusIcon
          className={`size-8 ${status === 'pending' ? 'animate-spin' : ''}`}
          strokeWidth={1.8}
        />
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          {content.title}
        </h1>

        <p className="text-sm leading-relaxed text-muted">
          {content.description}
        </p>
      </div>

      <Separator />

      <div className="flex w-full items-start gap-3 rounded-xl border border-separator/60 bg-surface-secondary/50 p-3.5 text-left">
        <InfoIcon
          className={`mt-0.5 size-4 shrink-0 ${content.infoIconClass}`}
        />

        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">
            {content.infoTitle}
          </span>

          <p className="text-xs leading-relaxed text-muted">
            {content.infoDescription}
          </p>
        </div>
      </div>
    </div>
  );
}
