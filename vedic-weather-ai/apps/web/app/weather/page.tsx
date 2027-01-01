"use client";

import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox, Loading, Metric } from "@/components/Status";

type WeatherPayload = {
  location: { name: string };
  current: Record<string, number | string | null>;
  hourly: { time: string[]; temperature_2m: number[]; precipitation: number[]; wind_speed_10m: number[] };
  daily: { time: string[]; precipitation_sum: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] };
  source: { provider: string; dataset: string; retrieved_at_utc: string };
};

export default function WeatherPage() {
  const { locationId, location } = useLocationState();
  const [data, setData] = useState<WeatherPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    apiGet<WeatherPayload>(`/v1/weather/forecast?location_id=${locationId}`)
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, [locationId]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Loading meteorological forecast…" />;

  const hourly = data.hourly.time.slice(0, 24).map((time, index) => ({
    time: time.slice(11, 16) || time.slice(5, 16),
    temperature: data.hourly.temperature_2m[index],
    precipitation: data.hourly.precipitation[index],
    wind: data.hourly.wind_speed_10m[index],
  }));

  return (
    <div className="grid gap-5">
      <div>
        <span className="badge badge-weather">Operational meteorology</span>
        <h2 className="mt-2 text-3xl font-semibold">Live weather · {data.location.name || location?.name}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Source {data.source.provider} / {data.source.dataset}. Retrieved {data.source.retrieved_at_utc}.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <Metric label="Temperature" value={`${data.current.temperature_2m ?? "—"} °C`} />
        <Metric label="Precipitation" value={`${data.current.precipitation ?? "—"} mm`} />
        <Metric label="Cloud cover" value={`${data.current.cloud_cover ?? "—"} %`} />
        <Metric label="Pressure" value={`${data.current.pressure_msl ?? "—"} hPa`} />
      </div>
      <div className="panel p-4">
        <h3 className="mb-3 font-medium">Next 24 hours</h3>
        <div className="h-72">
          <ResponsiveContainer>
            <LineChart data={hourly}>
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
      <div className="panel overflow-x-auto p-4">
        <h3 className="mb-3 font-medium">Daily forecast</h3>
        <table className="w-full text-left text-sm">
          <thead className="text-[var(--muted)]">
            <tr>
              <th className="py-2">Date</th>
              <th>Max °C</th>
              <th>Min °C</th>
              <th>Rain mm</th>
            </tr>
          </thead>
          <tbody>
            {data.daily.time.map((day, index) => (
              <tr key={day} className="border-t border-[var(--line)]">
                <td className="py-2">{day}</td>
                <td>{data.daily.temperature_2m_max[index]}</td>
                <td>{data.daily.temperature_2m_min[index]}</td>
                <td>{data.daily.precipitation_sum[index]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
