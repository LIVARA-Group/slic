import { Separator } from '@heroui/react';

interface AuthDividerProps {
  label: string;
}

export function AuthDivider({ label }: AuthDividerProps) {
  return (
    <div className="flex items-center gap-3">
      <Separator className="flex-1" />

      <span className="whitespace-nowrap text-[10px] font-medium tracking-widest text-muted">
        {label}
      </span>

      <Separator className="flex-1" />
    </div>
  );
}
