"use client";

import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { AstroContextStrip } from "@/components/AstroContextStrip";
import { ForecastTimeline } from "@/components/ForecastTimeline";
import { ErrorBox, Loading, Metric } from "@/components/Status";
import { formatRain, formatTemp, formatWind } from "@/lib/units";

type Timeline = {
  selected_utc: string;
  weather: {
    current: Record<string, number | string | null>;
    hourly: Array<{ time: string; temperature_2m: number | null; precipitation: number | null; precipitation_probability: number | null; wind_speed_10m: number | null }>;
    source: { provider: string; dataset?: string; retrieved_at_utc?: string };
  };
  astro: {
    panchanga: {
      tithi: { name: string; paksha: string };
      nakshatra: { name: string; pada: number };
      yoga: { name: string };
      lunar_phase: { phase_name: string };
      vara: { name: string };
    };
    events: Array<{ timestamp_utc: string; kind: string; label: string }>;
    calculation: { convention: string };
  };
};

export default function WeatherPage() {
  const { locationId, location, selectedUtc, units, setFreshness } = useLocationState();
  const [data, setData] = useState<Timeline | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    apiGet<Timeline>(`/v1/timeline?location_id=${locationId}&datetime=${encodeURIComponent(selectedUtc)}`)
      .then((payload) => {
        setData(payload);
        setFreshness(payload.weather.source.retrieved_at_utc || payload.selected_utc);
      })
      .catch((err: Error) => setError(err.message));
  }, [locationId, selectedUtc, setFreshness]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Loading meteorological forecast…" />;

  const chart = data.weather.hourly.slice(0, 24).map((point) => ({
    time: point.time.slice(11, 16) || point.time.slice(5, 16),
    temperature: point.temperature_2m,
    precipitation: point.precipitation,
  }));

  return (
    <div className="grid min-w-0 gap-5">
      <div>
        <span className="badge badge-weather">Operational meteorology</span>
        <h2 className="mt-2 text-3xl font-semibold">Live weather · {location?.name}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Source {data.weather.source.provider}. Selected {data.selected_utc}. Official warnings stay above this forecast.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <Metric label="Temperature" value={formatTemp(data.weather.current.temperature_2m as number, units)} />
        <Metric label="Precipitation" value={formatRain(data.weather.current.precipitation as number, units)} />
        <Metric label="Wind" value={formatWind(data.weather.current.wind_speed_10m as number, units)} />
        <Metric label="Pressure" value={`${data.weather.current.pressure_msl ?? "—"} hPa`} />
      </div>
      <AstroContextStrip panchanga={data.astro.panchanga} timestamp={data.selected_utc} convention={data.astro.calculation.convention} />
      <ForecastTimeline weather={data.weather.hourly} events={data.astro.events} />
      <div className="panel p-4">
        <h3 className="mb-3 font-medium">Next 24 hours</h3>
        <div className="h-72">
          <ResponsiveContainer>
            <LineChart data={chart}>
              <CartesianGrid stroke="#24415f" />
              <XAxis dataKey="time" stroke="#93a8c0" />
              <YAxis stroke="#93a8c0" />
              <Tooltip />
              <Line type="monotone" dataKey="temperature" stroke="#3ec7c2" dot={false} />
              <Line type="monotone" dataKey="precipitation" stroke="#7aa2ff" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
