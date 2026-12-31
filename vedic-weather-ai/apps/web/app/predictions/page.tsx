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
  weather_model: { expected_rainfall_mm: number | null; source: { provider: string }; note: string };
  experimental_astro_model: {
    validated: boolean;
    note: string;
    panchanga: { nakshatra: { name: string }; tithi: { name: string } };
    rule_matches: Array<{ rule_id: string }>;
  };
  official_alert: { disclaimer: string };
  combined_briefing?: { combined: { summary: string }; disclaimer: string };
  disclaimer: string;
};

export default function PredictionsPage() {
  const { locationId } = useLocationState();
  const [data, setData] = useState<Prediction | null>(null);
  const [history, setHistory] = useState<Prediction[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    apiPost<Prediction>(`/v1/predictions/run?location_id=${locationId}`, {})
      .then((payload) => {
        setData(payload);
        return apiGet<{ predictions: Prediction[] }>("/v1/predictions");
      })
      .then((payload) => setHistory(payload.predictions))
      .catch((err: Error) => setError(err.message));
  }, [locationId]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Assembling forecast comparison…" />;

  return (
    <div className="grid gap-5">
      <div>
        <h2 className="text-3xl font-semibold">Predictions · {data.location.name}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">Issued {data.issued_at_utc}. Valid from {data.valid_from}.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Metric label="Weather rainfall" value={`${data.weather_model.expected_rainfall_mm ?? "—"} mm`} hint={data.weather_model.source.provider} />
        <Metric label="Astro model" value={data.experimental_astro_model.validated ? "Validated" : "Unvalidated"} hint="Experimental only" />
        <Metric label="Rule matches" value={String(data.experimental_astro_model.rule_matches.length)} />
      </div>
      {data.combined_briefing ? (
        <div className="panel p-5">
          <div className="flex flex-wrap gap-2">
            <span className="badge badge-weather">Modern meteorology</span>
            <span className="badge badge-astro">Vedic astronomy</span>
          </div>
          <h3 className="mt-3 font-medium">Combined outlook</h3>
          <p className="mt-3 text-sm leading-6">{data.combined_briefing.combined.summary}</p>
          <p className="mt-3 text-sm text-[var(--muted)]">{data.combined_briefing.disclaimer}</p>
        </div>
      ) : null}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="panel p-5">
          <span className="badge badge-weather">Weather model</span>
          <p className="mt-3 text-sm text-[var(--muted)]">{data.weather_model.note}</p>
        </div>
        <div className="panel p-5">
          <span className="badge badge-astro">Experimental astro layer</span>
          <p className="mt-3 text-sm text-[var(--muted)]">{data.experimental_astro_model.note}</p>
          <p className="mt-3 text-sm">
            {data.experimental_astro_model.panchanga.tithi.name} · {data.experimental_astro_model.panchanga.nakshatra.name}
          </p>
        </div>
      </div>
      <div className="panel p-5 text-sm text-[var(--muted)]">
        <p>{data.official_alert.disclaimer}</p>
        <p className="mt-2">{data.disclaimer}</p>
      </div>
      <div className="panel p-5">
        <h3 className="font-medium">Saved predictions</h3>
        <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
          {history.map((item) => (
            <li key={item.prediction_id}>{item.prediction_id} · {item.location.name} · {item.issued_at_utc}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
