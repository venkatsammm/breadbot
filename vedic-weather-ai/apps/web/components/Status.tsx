export function Loading({ label }: { label: string }) {
  return <div className="panel p-6 text-[var(--muted)]">{label}</div>;
}

export function ErrorBox({ message }: { message: string }) {
  return <div className="panel border-[var(--alert)] p-6 text-[var(--alert)]">{message}</div>;
}

export function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="panel p-4">
      <div className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</div>
      <div className="mt-2 text-2xl font-semibold">{value}</div>
      {hint ? <div className="mt-1 text-xs text-[var(--muted)]">{hint}</div> : null}
    </div>
  );
}
