"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox, Loading, Metric } from "@/components/Status";

type Prediction = {
  prediction_id: string;
  issued_at_utc: string;
  valid_from: string;
  location: { name: string };
  prediction: {
    summary: string;
    outcome: string;
    rainfall_mm: number;
    rain_probability: number;
    model?: string;
    model_version?: string;
    evidence_status?: string;
    uncertainty?: { lower: number; upper: number };
    astro_research_signal?: { included_in_operational_prediction: boolean; status: string };
  };
};

export default function PredictionsPage() {
  const { locationId, selectedUtc } = useLocationState();
  const [data, setData] = useState<Prediction | null>(null);
  const [history, setHistory] = useState<Prediction[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    apiPost<Prediction>(`/v1/predictions/run?location_id=${locationId}&datetime=${encodeURIComponent(selectedUtc)}`, {})
      .then((payload) => {
        setData(payload);
        return apiGet<{ predictions: Prediction[] }>("/v1/predictions");
      })
      .then((payload) => setHistory(payload.predictions))
      .catch((err: Error) => setError(err.message));
  }, [locationId, selectedUtc]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Calculating prediction…" />;

  const result = data.prediction;
  return (
    <div className="grid gap-5">
      <div>
        <h2 className="text-3xl font-semibold">Prediction · {data.location.name}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          For {data.valid_from}. Issued {data.issued_at_utc}.
          {result.model_version ? ` Model ${result.model_version}.` : ""}
          {result.model === "weather_only" ? " Rainfall uses the weather model. Tithi, nakshatra, and yoga are calendar context." : ""}
          {result.model === "combined_weather_astro" ? " Rainfall uses the combined model after the holdout gain." : ""}
        </p>
      </div>
      <div className="panel p-5">
        <p className="text-2xl font-semibold">{result.summary}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Metric label="Outlook" value={result.outcome === "rain" ? "Rain" : "Dry"} />
        <Metric label="Rainfall" value={`${result.rainfall_mm} mm`} />
        <Metric label="Rain chance" value={`${Math.round(result.rain_probability * 100)}%`} />
        {result.uncertainty ? <Metric label="Amount range" value={`${result.uncertainty.lower}–${result.uncertainty.upper} mm`} /> : null}
      </div>
      <div className="panel p-5">
        <h3 className="font-medium">Saved predictions</h3>
        <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
          {history.map((item) => (
            <li key={item.prediction_id}>{item.valid_from} · {item.prediction?.summary || item.prediction_id}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
