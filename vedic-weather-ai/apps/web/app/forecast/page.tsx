"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ForecastTimeline } from "@/components/ForecastTimeline";
import { PredictionLoader } from "@/components/PredictionLoader";
import { WeatherIcon } from "@/components/WeatherIcon";
import { ErrorBox, Loading } from "@/components/Status";
import { conditionKind } from "@/lib/conditions";
import { displayTemp } from "@/lib/units";

type Daily = {
  time: string[];
  temperature_2m_max: Array<number | null>;
  temperature_2m_min: Array<number | null>;
  precipitation_sum: Array<number | null>;
  precipitation_probability_max?: Array<number | null>;
  cloud_cover_mean?: Array<number | null>;
};

type Timeline = {
  selected_utc: string;
  weather: {
    hourly: Array<{ time: string; temperature_2m: number | null; precipitation: number | null; precipitation_probability: number | null }>;
    daily: Daily;
    source: { provider: string };
  };
  astro: {
    events: Array<{ timestamp_utc: string; kind: string; label: string }>;
  };
};

function dayName(date: string) {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`)).toUpperCase();
}

function dayPhrase(rain: number | null, cloud: number | null | undefined) {
  if ((rain ?? 0) >= 5) return "Rain likely";
  if ((rain ?? 0) >= 0.5) return "A chance of rain";
  if ((cloud ?? 0) >= 60) return "Cloudy";
  if ((cloud ?? 0) >= 20) return "Partly cloudy";
  return "Mostly clear";
}

export default function ForecastPage() {
  const { locationId, location, selectedUtc, units, setFreshness } = useLocationState();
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

  const daily = data.weather.daily;

  return (
    <div className="grid min-w-0 gap-4">
      <div>
        <h1 className="text-3xl font-semibold">{location?.name}</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">10-day weather forecast</p>
      </div>
      <PredictionLoader />
      <ForecastTimeline weather={data.weather.hourly} events={data.astro.events} />
      <section className="panel p-4">
        <div className="card-title">
          <span>10-day weather forecast</span>
        </div>
        <ul>
          {daily.time.map((day, index) => (
            <li key={day} className="grid grid-cols-[72px_48px_88px_minmax(0,1fr)_52px] items-center gap-2 border-b border-[var(--line)] py-3 text-sm">
              <div>
                <div className="font-bold">{index === 0 ? "TODAY" : dayName(day)}</div>
                <div className="text-xs text-[var(--muted)]">{day.slice(5).replace("-", "/")}</div>
              </div>
              <WeatherIcon kind={conditionKind(null, daily.cloud_cover_mean?.[index], daily.precipitation_sum?.[index])} size={36} />
              <div>
                <span className="text-xl font-bold">{displayTemp(daily.temperature_2m_max?.[index], units)}</span>
                <span className="ml-1 text-[var(--muted)]">{displayTemp(daily.temperature_2m_min?.[index], units)}</span>
              </div>
              <div className="font-medium">{dayPhrase(daily.precipitation_sum?.[index] ?? null, daily.cloud_cover_mean?.[index])}</div>
              <div className="text-right text-[var(--muted)]">
                {daily.precipitation_probability_max?.[index] == null ? `${daily.precipitation_sum?.[index] ?? "—"} mm` : `${daily.precipitation_probability_max[index]}%`}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
