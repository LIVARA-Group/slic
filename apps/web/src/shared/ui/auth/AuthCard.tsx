import { Card } from '@heroui/react';
import type { ReactNode } from 'react';

interface AuthCardProps {
  children: ReactNode;
}

export function AuthCard({ children }: AuthCardProps) {
  return (
    <Card className="w-full border border-separator/70 bg-surface/80 p-7 shadow-2xl shadow-black/5 backdrop-blur-xl">
      {children}
    </Card>
  );
}
