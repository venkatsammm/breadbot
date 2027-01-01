"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { ErrorBox, Loading, Metric } from "@/components/Status";

type Validation = {
  experiments: Array<{
    experiment_id: string;
    created_at: string;
    comparison?: { brier_improvement_of_D_over_B?: number; astro_added_value?: boolean };
    conclusion?: string;
  }>;
};

export default function VerificationPage() {
  const [data, setData] = useState<Validation | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<Validation>("/v1/research/validation")
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Loading holdout verification…" />;

  const helped = data.experiments.filter((item) => item.comparison?.astro_added_value).length;

  return (
    <div className="grid gap-5">
      <div>
        <span className="badge badge-astro">Holdout verification</span>
        <h2 className="mt-2 text-3xl font-semibold">Verification</h2>
        <p className="mt-2 max-w-3xl text-sm text-[var(--muted)]">
          Each stored experiment compares a combined astro-weather model with a weather-only baseline on later dates.
          A positive result is recorded only when the combined model improves the Brier score.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Metric label="Stored experiments" value={String(data.experiments.length)} />
        <Metric label="Astro improved holdout" value={String(helped)} />
        <Metric label="No added value" value={String(data.experiments.length - helped)} />
      </div>
      {data.experiments.length === 0 ? (
        <div className="panel p-5 text-sm text-[var(--muted)]">
          No experiments are stored yet. Run one in the Research Lab to populate this page.
        </div>
      ) : (
        <div className="grid gap-4">
          {data.experiments.map((item) => (
            <div key={item.experiment_id} className="panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="font-mono text-sm">{item.experiment_id}</div>
                <span className={`badge ${item.comparison?.astro_added_value ? "badge-weather" : "badge-astro"}`}>
                  {item.comparison?.astro_added_value ? "Astro added value" : "No added value"}
                </span>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">Created {item.created_at}</p>
              <p className="mt-2 text-sm">Brier improvement of D over B: {item.comparison?.brier_improvement_of_D_over_B ?? "—"}</p>
              <p className="mt-3 text-sm leading-6 text-[var(--muted)]">{item.conclusion}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
