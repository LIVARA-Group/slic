import type { LucideIcon } from 'lucide-react';
import { AlertCircle, Check, LoaderCircle, MailCheck, ShieldCheck } from 'lucide-react';

export type VerificationStatusType = 'success' | 'error' | 'pending';

interface VerificationStatusConfig {
  icon: LucideIcon;
  infoIcon: LucideIcon;
  title: string;
  description: string;
  infoTitle: string;
  infoDescription: string;
  iconClass: string;
  infoIconClass: string;
}

export function getVerificationStatus(
  status: VerificationStatusType,
  errorMessage?: string,
): VerificationStatusConfig {
  const statuses: Record<VerificationStatusType, VerificationStatusConfig> = {
    success: {
      icon: Check,
      infoIcon: ShieldCheck,
      title: 'Email verified',
      description: 'Your email address has been successfully verified. Your SLIC account is ready.',
      infoTitle: 'Email address confirmed',
      infoDescription: 'Your account is now associated with a verified email address.',
      iconClass: 'bg-success/10 text-success',
      infoIconClass: 'text-success',
    },

    error: {
      icon: AlertCircle,
      infoIcon: AlertCircle,
      title: 'Verification failed',
      description: errorMessage ?? 'Failed to confirm email address.',
      infoTitle: 'Unable to verify',
      infoDescription:
        'Check your link or request a new verification email from your account settings.',
      iconClass: 'bg-danger/10 text-danger',
      infoIconClass: 'text-danger',
    },

    pending: {
      icon: LoaderCircle,
      infoIcon: MailCheck,
      title: 'Verifying your email',
      description: 'Please wait while we securely confirm your email address.',
      infoTitle: 'Checking verification link',
      infoDescription: 'This should only take a moment. You can keep this page open.',
      iconClass: 'bg-accent/10 text-accent',
      infoIconClass: 'text-accent',
    },
  };

  return statuses[status];
}
