import { Separator } from '@heroui/react';
import { AuthCard } from '@/shared/ui/auth/AuthCard';
import { AuthDivider } from '@/shared/ui/auth/AuthDivider';
import { AuthLayout } from '@/shared/ui/auth/AuthLayout';
import { AuthSecurityNotice } from '@/shared/ui/auth/AuthSecurityNotice';
import { SignUpFooter } from './components/SignUpFooter';
import { SignUpForm } from './components/SignUpForm';
import { SignUpHeader } from './components/SignUpHeader';
import { useSignUpMutation } from '@/features/auth/api/sign-up.mutation';

export function SignUpPage() {
  const { mutate, isPending } = useSignUpMutation();

  return (
    <AuthLayout>
      <AuthCard>
        <div className="flex flex-col gap-5">
          <SignUpHeader />

          <SignUpForm mutate={mutate} isPending={isPending} />

          <AuthDivider label="SECURE REGISTRATION" />

          <AuthSecurityNotice description="Register with your device's biometrics or security key. Your private key is never shared with SLIC." />

          <Separator />

          <SignUpFooter />
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
