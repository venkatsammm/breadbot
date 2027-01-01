"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ForecastTimeline } from "@/components/ForecastTimeline";
import { PredictionLoader } from "@/components/PredictionLoader";
import { ErrorBox, Loading } from "@/components/Status";

type Timeline = {
  selected_utc: string;
  weather: {
    current?: { temperature_2m?: number | null };
    hourly: Array<{ time: string; temperature_2m: number | null; precipitation: number | null; precipitation_probability: number | null; wind_speed_10m?: number | null }>;
    daily: { time: string[]; temperature_2m_max: number[]; precipitation_sum: number[]; precipitation_probability_max?: number[] };
    source: { provider: string };
  };
  astro: {
    panchanga: {
      tithi: { name: string; paksha: string };
      nakshatra: { name: string; pada: number };
      yoga: { name: string };
      karana?: { name: string };
      lunar_phase: { phase_name: string };
      vara: { name: string };
    };
    events: Array<{ timestamp_utc: string; kind: string; label: string }>;
    calculation: { convention: string };
    rule_matches: Array<{ rule_id: string; interpretation: string }>;
  };
  evidence: { label: string; note: string };
  disclaimer: string;
};

export default function ForecastPage() {
  const { locationId, location, selectedUtc, setFreshness } = useLocationState();
  const [data, setData] = useState<Timeline | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    apiGet<Timeline>(`/v1/timeline?location_id=${locationId}&datetime=${encodeURIComponent(selectedUtc)}&hours=48`)
      .then((payload) => {
        setData(payload);
        setFreshness(payload.selected_utc);
      })
      .catch((err: Error) => setError(err.message));
  }, [locationId, selectedUtc, setFreshness]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Loading forecast…" />;

  return (
    <div className="grid min-w-0 gap-5">
      <div>
        <h2 className="text-3xl font-semibold">Forecast · {location?.name}</h2>
      </div>
      <PredictionLoader />
      <ForecastTimeline weather={data.weather.hourly} events={data.astro.events} />
      <div className="panel overflow-x-auto p-4">
        <h3 className="mb-3 font-medium">Daily operational forecast</h3>
        <table className="w-full text-left text-sm">
          <thead className="text-[var(--muted)]">
            <tr><th className="py-2">Date</th><th>Max °C</th><th>Rain mm</th><th>Rain probability</th></tr>
          </thead>
          <tbody>
            {data.weather.daily.time.map((day, index) => (
              <tr key={day} className="border-t border-[var(--line)]">
                <td className="py-2">{day}</td>
                <td>{data.weather.daily.temperature_2m_max[index]}</td>
                <td>{data.weather.daily.precipitation_sum[index]}</td>
                <td>{data.weather.daily.precipitation_probability_max?.[index] ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
