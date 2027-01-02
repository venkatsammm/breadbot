export function WeatherIcon({ kind, size = 56 }: { kind: "sun" | "cloud" | "rain" | "night"; size?: number }) {
  if (kind === "rain") {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <ellipse cx="30" cy="28" rx="18" ry="12" fill="#9eb6cc" />
        <ellipse cx="42" cy="32" rx="14" ry="10" fill="#7f9bb3" />
        <path d="M22 46v8M32 44v10M42 46v8" stroke="#4f8fd6" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "cloud") {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="40" cy="24" r="10" fill="#f0b429" />
        <ellipse cx="28" cy="36" rx="18" ry="12" fill="#c5d4e4" />
        <ellipse cx="42" cy="38" rx="14" ry="10" fill="#a9bdd1" />
      </svg>
    );
  }
  if (kind === "night") {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path d="M38 12a18 18 0 1 0 14 28 16 16 0 1 1-14-28z" fill="#f0b429" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="14" fill="#f0b429" />
      <g stroke="#f0b429" strokeWidth="3" strokeLinecap="round">
        <path d="M32 8v6M32 50v6M8 32h6M50 32h6M14 14l4 4M46 46l4 4M50 14l-4 4M18 46l-4 4" />
      </g>
    </svg>
  );
}
