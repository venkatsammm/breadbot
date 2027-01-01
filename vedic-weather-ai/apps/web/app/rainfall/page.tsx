"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { AstroStripLoader } from "@/components/AstroStripLoader";
import { ErrorBox, Loading, Metric } from "@/components/Status";

type RainPayload = {
  location: { name: string };
  start_date: string;
  end_date: string;
  daily: { time: string[]; precipitation_sum: Array<number | null> };
  source: { provider: string; dataset: string };
};

export default function RainfallPage() {
  const { locationId, location } = useLocationState();
  const [data, setData] = useState<RainPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    apiGet<RainPayload>(`/v1/weather/rainfall?location_id=${locationId}`)
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, [locationId]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Loading historical rainfall…" />;

  const series = data.daily.time.map((day, index) => ({
    day,
    precipitation: data.daily.precipitation_sum[index] ?? 0,
  }));
  const total = series.reduce((sum, item) => sum + item.precipitation, 0);
  const wetDays = series.filter((item) => item.precipitation >= 2.5).length;
  const peak = series.reduce((best, item) => (item.precipitation > best.precipitation ? item : best), series[0]);

  return (
    <div className="grid gap-5">
      <div>
        <span className="badge badge-weather">Historical observations</span>
        <h2 className="mt-2 text-3xl font-semibold">Rainfall · {data.location.name || location?.name}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {data.start_date} to {data.end_date}. Source {data.source.provider} / {data.source.dataset}.
        </p>
      </div>
      <AstroStripLoader />
      <div className="grid gap-4 md:grid-cols-3">
        <Metric label="Period total" value={`${total.toFixed(1)} mm`} />
        <Metric label="Rain days ≥ 2.5 mm" value={String(wetDays)} />
        <Metric label="Peak day" value={`${peak.precipitation.toFixed(1)} mm`} hint={peak.day} />
      </div>
      <div className="panel p-4">
        <h3 className="mb-3 font-medium">Daily precipitation</h3>
        <div className="h-80">
          <ResponsiveContainer>
            <BarChart data={series.filter((_, index) => index % 3 === 0)}>
              <CartesianGrid stroke="#24415f" />
              <XAxis dataKey="day" hide />
              <YAxis stroke="#93a8c0" />
              <Tooltip />
              <Bar dataKey="precipitation" fill="#3ec7c2" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
