"use client";

type Panchanga = {
  tithi: { name: string; paksha: string };
  nakshatra: { name: string; pada: number };
  yoga: { name: string };
  lunar_phase: { phase_name: string };
  vara?: { name: string };
};

export function AstroContextStrip({
  panchanga,
  timestamp,
  convention,
}: {
  panchanga: Panchanga;
  timestamp: string;
  convention?: string;
}) {
  return (
    <section className="panel p-4" aria-label="Astro context">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="badge badge-astro">Astro context · not a forecast</span>
        <span className="font-mono text-xs text-[var(--muted)]">{timestamp}</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 text-sm md:grid-cols-5">
        <div><div className="text-xs text-[var(--muted)]">Lunar phase</div>{panchanga.lunar_phase.phase_name.replaceAll("_", " ")}</div>
        <div><div className="text-xs text-[var(--muted)]">Tithi</div>{panchanga.tithi.name} · {panchanga.tithi.paksha}</div>
        <div><div className="text-xs text-[var(--muted)]">Nakshatra</div>{panchanga.nakshatra.name} pada {panchanga.nakshatra.pada}</div>
        <div><div className="text-xs text-[var(--muted)]">Yoga</div>{panchanga.yoga.name}</div>
        <div><div className="text-xs text-[var(--muted)]">Vara</div>{panchanga.vara?.name || "—"}</div>
      </div>
      {convention ? <p className="mt-3 text-xs text-[var(--muted)]">{convention}</p> : null}
    </section>
  );
}
