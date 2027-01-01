"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { AstroContextStrip } from "@/components/AstroContextStrip";
import { ErrorBox, Loading, Metric } from "@/components/Status";
import { formatRain } from "@/lib/units";

type Panchanga = {
  tithi: { name: string; paksha: string };
  nakshatra: { name: string; pada: number };
  yoga: { name: string };
  lunar_phase: { phase_name: string };
  vara?: { name: string };
};

type Prediction = {
  prediction_id: string;
  issued_at_utc: string;
  valid_from: string | null;
  valid_to: string | null;
  location: { name: string };
  weather_model: {
    expected_rainfall_mm: number | null;
    rainfall_probability_proxy: number | null;
    source: { provider: string; retrieved_at_utc?: string };
    note: string;
  };
  experimental_astro_model: {
    validated: boolean;
    note: string;
    panchanga: Panchanga;
    rule_matches: Array<{ rule_id: string; interpretation: string; disclaimer?: string }>;
  };
  official_alert: { disclaimer: string };
  combined_briefing?: { combined: { summary: string }; disclaimer: string };
  model_version?: string;
  sources?: string[];
  disclaimer: string;
};

export default function PredictionsPage() {
  const { locationId, location, selectedUtc, units, setFreshness } = useLocationState();
  const [data, setData] = useState<Prediction | null>(null);
  const [history, setHistory] = useState<Prediction[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    apiPost<Prediction>(`/v1/predictions/run?location_id=${locationId}&datetime=${encodeURIComponent(selectedUtc)}`, {
      datetime: selectedUtc,
    })
      .then((payload) => {
        setData(payload);
        setFreshness(payload.weather_model.source.retrieved_at_utc || payload.issued_at_utc);
        return apiGet<{ predictions: Prediction[] }>("/v1/predictions");
      })
      .then((payload) => setHistory(payload.predictions))
      .catch((err: Error) => setError(err.message));
  }, [locationId, selectedUtc, setFreshness]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Assembling forecast comparison…" />;

  const proxy = data.weather_model.rainfall_probability_proxy;
  return (
    <div className="grid min-w-0 gap-5">
      <div>
        <span className="badge badge-weather">Operational forecast</span>
        <h2 className="mt-2 text-3xl font-semibold">Predictions · {data.location.name}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Issued for {data.issued_at_utc}. Valid {data.valid_from || "—"} to {data.valid_to || "—"}.
          Source {data.weather_model.source.provider}. Model {data.model_version || "0.2.0"}.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Metric
          label="Weather rainfall"
          value={formatRain(data.weather_model.expected_rainfall_mm, units)}
          hint={data.weather_model.source.provider}
        />
        <Metric
          label="Display probability"
          value={proxy == null ? "—" : `${Math.round(proxy * 100)}%`}
          hint="Derived from the rainfall forecast"
        />
        <Metric
          label="Astro model"
          value={data.experimental_astro_model.validated ? "Validated" : "Unvalidated"}
          hint="Experimental / not a forecast"
        />
      </div>
      <div className="panel p-5">
        <span className="badge badge-weather">Weather model</span>
        <p className="mt-3 text-sm leading-6">
          {location?.name || data.location.name} rainfall for {data.valid_from || "the forecast day"} is{" "}
          {formatRain(data.weather_model.expected_rainfall_mm, units)} from {data.weather_model.source.provider}.
        </p>
        <p className="mt-2 text-sm text-[var(--muted)]">{data.weather_model.note}</p>
      </div>
      <AstroContextStrip
        panchanga={data.experimental_astro_model.panchanga}
        timestamp={data.issued_at_utc}
        convention="Sidereal Lahiri. Astro values are calculated context, not a forecast."
      />
      <div className="panel p-5">
        <span className="badge badge-experimental">Experimental / not validated</span>
        <h3 className="mt-3 font-medium">Research rule matches</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">{data.experimental_astro_model.note}</p>
        {data.experimental_astro_model.rule_matches.length === 0 ? (
          <p className="mt-3 text-sm">No configured research rule matched this timestamp.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {data.experimental_astro_model.rule_matches.map((rule) => (
              <li key={rule.rule_id} className="rounded-lg bg-[#10243a] p-3">
                <div className="font-mono text-xs text-[#c4b5fd]">{rule.rule_id}</div>
                <div className="mt-1 text-[var(--muted)]">{rule.interpretation}</div>
              </li>
            ))}
          </ul>
        )}
        <Link href="/research" className="mt-4 inline-block text-sm text-[var(--weather)]">
          Open Research & Evidence
        </Link>
      </div>
      {data.combined_briefing ? (
        <div className="panel p-5">
          <div className="flex flex-wrap gap-2">
            <span className="badge badge-weather">Modern meteorology</span>
            <span className="badge badge-astro">Vedic astronomy</span>
          </div>
          <h3 className="mt-3 font-medium">Combined comparison</h3>
          <p className="mt-3 text-sm leading-6">{data.combined_briefing.combined.summary}</p>
          <p className="mt-3 text-sm text-[var(--muted)]">{data.combined_briefing.disclaimer}</p>
        </div>
      ) : null}
      <div className="panel p-5 text-sm text-[var(--muted)]">
        <p>{data.official_alert.disclaimer}</p>
        <p className="mt-2">{data.disclaimer}</p>
        {data.sources?.length ? <p className="mt-2">Sources: {data.sources.join(", ")}.</p> : null}
      </div>
      <div className="panel p-5">
        <h3 className="font-medium">Saved predictions</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">Saved runs stay in this server session only.</p>
        <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
          {history.map((item, index) => (
            <li key={`${item.prediction_id}-${index}`}>
              {item.location.name} · {item.issued_at_utc} · {formatRain(item.weather_model.expected_rainfall_mm, units)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
