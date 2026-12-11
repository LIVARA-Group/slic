import { Separator } from '@heroui/react';
import { AuthCard } from '@/shared/ui/auth/AuthCard';
import { AuthDivider } from '@/shared/ui/auth/AuthDivider';
import { AuthLayout } from '@/shared/ui/auth/AuthLayout';
import { AuthSecurityNotice } from '@/shared/ui/auth/AuthSecurityNotice';
import { SignInFooter } from './components/SignInFooter';
import { SignInForm } from './components/SignInForm';
import { SignInHeader } from './components/SignInHeader';

export function SignInPage() {
  return (
    <AuthLayout>
      <AuthCard>
        <div className="flex flex-col gap-5">
          <SignInHeader />

          <SignInForm />

          <AuthDivider label="SECURE AUTHENTICATION" />

          <AuthSecurityNotice description="Authenticate with your device's biometrics or security key. Your private key is never shared with SLIC." />

          <Separator />

          <SignInFooter />
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
