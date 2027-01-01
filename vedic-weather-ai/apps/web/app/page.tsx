"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { UnifiedMapLoader } from "@/components/UnifiedMapLoader";
import { ForecastTimeline } from "@/components/ForecastTimeline";
import { PredictionLoader } from "@/components/PredictionLoader";
import { WeatherIcon } from "@/components/WeatherIcon";
import { ErrorBox, Loading } from "@/components/Status";
import { conditionKind, conditionLabel, windDirection } from "@/lib/conditions";
import { displayTemp, formatWind } from "@/lib/units";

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
    current: Record<string, number | string | null>;
    hourly: Array<{ time: string; temperature_2m: number | null; precipitation: number | null; precipitation_probability: number | null }>;
    daily?: Daily;
    source: { provider: string; retrieved_at_utc?: string };
  };
  astro: {
    events: Array<{ timestamp_utc: string; kind: string; label: string }>;
  };
};

type Overview = {
  location: { name: string; region?: string | null; country?: string };
  alerts: { official_links: Array<{ name: string; url: string }> };
  cyclones?: { events: Array<{ id: string; name: string; latitude: number | null; longitude: number | null }> };
};

function hourLabel(time: string) {
  const hour = Number(time.slice(11, 13));
  const minute = time.slice(14, 16);
  if (!Number.isFinite(hour)) return time.slice(11, 16);
  const suffix = hour >= 12 ? "PM" : "AM";
  const clock = `${hour % 12 || 12}${minute && minute !== "00" ? `:${minute}` : ""}`;
  return `${clock} ${suffix}`;
}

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

export default function OverviewPage() {
  const { locationId, locations, location, setLocationId, selectedUtc, units, setFreshness } = useLocationState();
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setTimeline(null);
    setError("");
    Promise.all([
      apiGet<Timeline>(`/v1/timeline?location_id=${locationId}&datetime=${encodeURIComponent(selectedUtc)}&hours=24`),
      apiGet<Overview>(`/v1/overview?location_id=${locationId}&datetime=${encodeURIComponent(selectedUtc)}`),
    ])
      .then(([nextTimeline, nextOverview]) => {
        setTimeline(nextTimeline);
        setOverview(nextOverview);
        setFreshness(nextTimeline.weather.source.retrieved_at_utc || nextTimeline.selected_utc);
      })
      .catch((err: Error) => setError(err.message));
  }, [locationId, selectedUtc, setFreshness]);

  if (error) return <ErrorBox message={error} />;
  if (!timeline || !overview) return <Loading label="Loading weather…" />;

  const current = timeline.weather.current;
  const daily = timeline.weather.daily;
  const tomorrow = daily?.time?.[1];
  const condition = conditionLabel(current.weather_code, current.cloud_cover as number | null);
  const kind = conditionKind(current.weather_code, current.cloud_cover as number | null, current.precipitation as number | null);
  const place = `${overview.location.name}${overview.location.region ? `, ${overview.location.region}` : ""}`;

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="grid min-w-0 gap-4">
        <div>
          <h1 className="text-3xl font-semibold">{place}</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">{overview.location.country || location?.country}</p>
        </div>
        <PredictionLoader />
        {tomorrow ? (
          <div className="panel px-4 py-3 text-sm">
            Tomorrow: {dayPhrase(daily?.precipitation_sum?.[1] ?? null, daily?.cloud_cover_mean?.[1])} Hi: {displayTemp(daily?.temperature_2m_max?.[1], units)}
          </div>
        ) : null}
        <section className="panel p-4">
          <div className="card-title">
            <span>Current weather</span>
            <span>{hourLabel(String(current.time || ""))}</span>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="flex items-center gap-3">
              <WeatherIcon kind={kind} size={72} />
              <div>
                <div className="text-6xl font-bold leading-none">{displayTemp(current.temperature_2m as number, units)}</div>
                <div className="mt-2 text-sm text-[var(--muted)]">
                  Feels like {displayTemp((current.apparent_temperature ?? current.temperature_2m) as number, units)}
                </div>
                <div className="mt-2 font-semibold">{condition}</div>
              </div>
            </div>
            <dl className="text-sm">
              {[
                ["Humidity", current.relative_humidity_2m == null ? "—" : `${Math.round(Number(current.relative_humidity_2m))}%`],
                ["Wind", `${windDirection(current.wind_direction_10m as number)} ${formatWind(current.wind_speed_10m as number, units)}`.trim()],
                ["Wind gusts", formatWind(current.wind_gusts_10m as number, units)],
                ["Pressure", current.pressure_msl == null ? "—" : `${Math.round(Number(current.pressure_msl))} hPa`],
                ["Cloud cover", current.cloud_cover == null ? "—" : `${Math.round(Number(current.cloud_cover))}%`],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between border-b border-[var(--line)] py-2">
                  <dt className="text-[var(--muted)]">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <section className="panel overflow-hidden p-4">
          <div className="card-title mb-3">
            <span>{overview.location.name} weather radar</span>
          </div>
          <UnifiedMapLoader
            locations={locations}
            selected={location}
            onSelect={setLocationId}
            cyclones={overview.cyclones?.events || []}
          />
        </section>
        <ForecastTimeline weather={timeline.weather.hourly} events={timeline.astro.events} />
        {daily?.time?.length ? (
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
        ) : null}
      </div>
      <aside className="grid gap-4 self-start">
        <section className="panel p-4">
          <div className="card-title">
            <span>Official sources</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {overview.alerts.official_links.map((link) => (
              <a key={link.name} href={link.url} target="_blank" rel="noreferrer" className="badge badge-alert">
                {link.name}
              </a>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}
