"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiPost } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox, Metric } from "@/components/Status";

type Experiment = {
  experiment_id: string;
  conclusion: string;
  classification: Record<string, { brier_score: number; log_loss?: number; accuracy: number; f1: number; recall: number; prevalence?: number }>;
  regression: Record<string, { mae: number; rmse: number }>;
  heavy_rain?: { weather_only: { brier_score: number }; prevalence: number };
  split: { train_rows: number; validation_rows: number; test_rows: number; train_end: string; test_start: string; leakage_control?: string };
  critical_comparison: {
    brier_improvement_of_D_over_B: number;
    astro_added_value: boolean;
    brier_improvement_ci?: { low: number; high: number };
    placebo_brier_improvement?: number | null;
  };
  monthly_rainfall: Array<{ month: string; precipitation_mm: number }>;
  sources: Array<string | { provider: string; dataset: string }>;
};

const LABELS: Record<string, string> = {
  M0_climatology: "M0 · Climatology",
  M0_persistence: "M0 · Persistence",
  M1_weather_only: "M1 · Weather only",
  M2_astro_only: "M2 · Astro only",
  M3_combined: "M3 · Combined",
  M4_placebo: "M4 · Placebo astro",
};

export default function ResearchPage() {
  const { locationId, location } = useLocationState();
  const [start, setStart] = useState("2022-01-01");
  const [end, setEnd] = useState("2024-12-31");
  const [threshold, setThreshold] = useState(0.1);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Experiment | null>(null);

  async function run() {
    setRunning(true);
    setError("");
    try {
      const data = await apiPost<Experiment>("/v1/research/experiments/run", {
        location_id: locationId,
        start_date: start,
        end_date: end,
        rain_threshold_mm: threshold,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Experiment failed");
    } finally {
      setRunning(false);
    }
  }

  const chart = result
    ? Object.entries(result.classification).map(([key, value]) => ({
        model: LABELS[key] || key,
        brier: value.brier_score,
      }))
    : [];

  return (
    <div className="grid gap-5">
      <div>
        <span className="badge badge-astro">Independent evaluation</span>
        <h2 className="mt-2 text-3xl font-semibold">Research & evidence</h2>
        <p className="mt-2 text-sm"><a className="badge badge-experimental" href="/verification">Open holdout verification</a></p>
        <p className="mt-2 max-w-3xl text-sm text-[var(--muted)]">
          Experiments compare persistence, climatology, weather-only, astro-only, combined, and time-shifted placebo models.
          Weather inputs come from the previous day. The combined model is used for rainfall only if it beats weather-only on the later holdout.
        </p>
      </div>
      <div className="panel grid gap-4 p-5 md:grid-cols-5">
        <label className="text-sm">
          Start
          <input value={start} onChange={(e) => setStart(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2" />
        </label>
        <label className="text-sm">
          End
          <input value={end} onChange={(e) => setEnd(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2" />
        </label>
        <label className="text-sm">
          Rain threshold mm
          <input type="number" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2" />
        </label>
        <div className="text-sm">
          Location
          <div className="mt-2">{location?.name}</div>
        </div>
        <button
          onClick={run}
          disabled={running}
          className="rounded-lg bg-[var(--weather)] px-4 py-2 font-medium text-white disabled:opacity-60"
        >
          {running ? "Running…" : "Run experiment"}
        </button>
      </div>
      {error ? <ErrorBox message={error} /> : null}
      {result ? (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <Metric label="Train rows" value={String(result.split.train_rows)} hint={`through ${result.split.train_end}`} />
            <Metric label="Test rows" value={String(result.split.test_rows)} hint={`from ${result.split.test_start}`} />
            <Metric
              label="Brier M1 − M3"
              value={String(result.critical_comparison.brier_improvement_of_D_over_B)}
              hint={result.critical_comparison.brier_improvement_ci ? `90% interval ${result.critical_comparison.brier_improvement_ci.low} to ${result.critical_comparison.brier_improvement_ci.high}` : "Positive means astro helped"}
            />
            <Metric label="Astro added value" value={result.critical_comparison.astro_added_value ? "Yes" : "No"} hint={result.split.leakage_control} />
          </div>
          <div className="panel p-5">
            <h3 className="font-medium">Holdout conclusion</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{result.conclusion}</p>
          </div>
          <div className="panel p-4">
            <h3 className="mb-3 font-medium">Brier score by experiment · lower is better</h3>
            <div className="h-72">
              <ResponsiveContainer>
                <BarChart data={chart}>
                  <CartesianGrid stroke="#e2e8f0" />
                  <XAxis dataKey="model" stroke="#6b7280" />
                  <YAxis stroke="#6b7280" />
                  <Tooltip />
                  <Bar dataKey="brier" fill="#e0a14a" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="panel overflow-x-auto p-4">
            <table className="w-full text-left text-sm">
              <thead className="text-[var(--muted)]">
                <tr>
                  <th className="py-2">Model</th>
                  <th>Brier</th>
                  <th>Log loss</th>
                  <th>Accuracy</th>
                  <th>F1</th>
                  <th>Recall</th>
                  <th>MAE mm</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(result.classification).map(([key, value]) => (
                  <tr key={key} className="border-t border-[var(--line)]">
                    <td className="py-2">{LABELS[key]}</td>
                    <td>{value.brier_score}</td>
                    <td>{value.log_loss ?? "—"}</td>
                    <td>{value.accuracy}</td>
                    <td>{value.f1}</td>
                    <td>{value.recall}</td>
                    <td>{result.regression[key]?.mae}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}
