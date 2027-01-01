"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiPost } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox, Metric } from "@/components/Status";

type Experiment = {
  experiment_id: string;
  conclusion: string;
  split: { train_rows: number; validation_rows: number; test_rows: number; train_end: string; test_start: string };
  classification: Record<string, { brier_score: number; accuracy: number; f1: number; recall: number }>;
  regression: Record<string, { mae: number; rmse: number }>;
  critical_comparison: { brier_improvement_of_D_over_B: number; astro_added_value: boolean };
  monthly_rainfall: Array<{ month: string; precipitation_mm: number }>;
  sources: Array<string | { provider: string; dataset: string }>;
};

const LABELS: Record<string, string> = {
  A_climatology: "A · Climatology",
  B_weather_only: "B · Weather only",
  C_astro_only: "C · Astro only",
  D_combined: "D · Combined",
};

export default function ResearchPage() {
  const { locationId, location } = useLocationState();
  const [start, setStart] = useState("2022-01-01");
  const [end, setEnd] = useState("2024-12-31");
  const [threshold, setThreshold] = useState(2.5);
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
          Experiments compare climatology, weather-only, astro-only, and combined models on a chronological holdout.
          The critical test is whether the combined model beats weather-only on unseen later dates.
        </p>
      </div>
      <div className="panel grid gap-4 p-5 md:grid-cols-5">
        <label className="text-sm">
          Start
          <input value={start} onChange={(e) => setStart(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2" />
        </label>
        <label className="text-sm">
          End
          <input value={end} onChange={(e) => setEnd(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2" />
        </label>
        <label className="text-sm">
          Rain threshold mm
          <input type="number" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2" />
        </label>
        <div className="text-sm">
          Location
          <div className="mt-2">{location?.name}</div>
        </div>
        <button
          onClick={run}
          disabled={running}
          className="rounded-lg bg-[var(--weather)] px-4 py-2 font-medium text-[#06201f] disabled:opacity-60"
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
            <Metric label="Brier D − B" value={String(result.critical_comparison.brier_improvement_of_D_over_B)} hint="Positive means astro helped" />
            <Metric label="Astro added value" value={result.critical_comparison.astro_added_value ? "Yes" : "No"} />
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
                  <CartesianGrid stroke="#24415f" />
                  <XAxis dataKey="model" stroke="#93a8c0" />
                  <YAxis stroke="#93a8c0" />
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
