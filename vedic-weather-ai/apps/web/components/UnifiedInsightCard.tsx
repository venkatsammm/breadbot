"use client";

type Insight = {
  weather: string;
  astro: string;
  evidence: string;
  provenance: string;
};

export function UnifiedInsightCard({ insight }: { insight: Insight }) {
  return (
    <section className="panel p-5" aria-label="Combined insight">
      <div className="flex flex-wrap gap-2">
        <span className="badge badge-weather">Operational forecast</span>
        <span className="badge badge-astro">Astro context</span>
        <span className="badge badge-experimental">Experimental</span>
      </div>
      <h3 className="mt-3 font-medium">Combined insight</h3>
      <dl className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <dt className="text-xs uppercase tracking-wide text-[var(--weather)]">Weather outlook</dt>
          <dd className="mt-2 text-sm leading-6">{insight.weather}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-[#c4b5fd]">Vedic astro context</dt>
          <dd className="mt-2 text-sm leading-6">{insight.astro}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-[var(--experimental)]">Research result</dt>
          <dd className="mt-2 text-sm leading-6">{insight.evidence}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-[var(--muted)]">Confidence and provenance</dt>
          <dd className="mt-2 text-sm leading-6 text-[var(--muted)]">{insight.provenance}</dd>
        </div>
      </dl>
    </section>
  );
}
