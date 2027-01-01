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
    panchanga: { tithi: string; nakshatra: string; yoga: string };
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
        <p className="mt-2 text-sm text-[var(--muted)]">For {data.valid_from}. Issued {data.issued_at_utc}.</p>
      </div>
      <div className="panel p-5">
        <div className="flex flex-wrap gap-2">
          <span className="badge badge-weather">Weather</span>
          <span className="badge badge-astro">Astro</span>
        </div>
        <p className="mt-4 text-2xl font-semibold">{result.summary}</p>
        <p className="mt-3 text-sm text-[var(--muted)]">
          {result.panchanga.tithi} · {result.panchanga.nakshatra} · {result.panchanga.yoga}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Metric label="Outlook" value={result.outcome === "rain" ? "Rain" : "Dry"} />
        <Metric label="Rainfall" value={`${result.rainfall_mm} mm`} />
        <Metric label="Rain chance" value={`${Math.round(result.rain_probability * 100)}%`} />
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
