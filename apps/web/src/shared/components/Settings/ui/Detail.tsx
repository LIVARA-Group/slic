export function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1">
      <span className="text-xs text-muted">{label}</span>
      <span className="break-all text-sm font-medium">{value}</span>
    </div>
  );
}
