"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox, Loading } from "@/components/Status";
import { displayTemp } from "@/lib/units";

type YearMonth = {
  month: string;
  label: string;
  rainfall_mm: number | null;
  rainfall_anomaly_mm: number | null;
  temperature_c: number | null;
  typical_rainfall_mm: number | null;
  basis: "seasonal" | "typical";
};

type YearPayload = {
  location: { name: string };
  summary: string;
  months: YearMonth[];
  seasonal_through: string | null;
  typical_years: string;
  source: { note: string };
};

function anomalyText(value: number | null) {
  if (value == null) return "—";
  if (value > 0) return `+${value} mm`;
  return `${value} mm`;
}

export default function YearPage() {
  const { locationId, location, units, setFreshness } = useLocationState();
  const [data, setData] = useState<YearPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    apiGet<YearPayload>(`/v1/forecast/year?location_id=${locationId}`)
      .then((payload) => {
        setData(payload);
        setFreshness(new Date().toISOString());
      })
      .catch((err: Error) => setError(err.message));
  }, [locationId, setFreshness]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Loading the year outlook…" />;

  const chart = data.months.map((month) => ({
    month: month.label.slice(0, 3),
    rainfall: month.rainfall_mm ?? 0,
    typical: month.typical_rainfall_mm ?? 0,
  }));
  const seasonalRain = data.months.filter((month) => month.basis === "seasonal").reduce((sum, month) => sum + (month.rainfall_mm || 0), 0);
  const yearRain = data.months.reduce((sum, month) => sum + (month.rainfall_mm || 0), 0);

  return (
    <div className="grid min-w-0 gap-4">
      <div>
        <h1 className="text-3xl font-semibold">{location?.name}</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">12-month rainfall outlook</p>
      </div>
      <section className="panel p-5">
        <p className="text-lg font-semibold leading-snug">{data.summary}</p>
        <p className="mt-3 text-sm text-[var(--muted)]">{data.source.note}</p>
      </section>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="panel p-4">
          <div className="text-sm text-[var(--muted)]">Seasonal rainfall</div>
          <div className="mt-1 text-2xl font-semibold">{Math.round(seasonalRain)} mm</div>
        </div>
        <div className="panel p-4">
          <div className="text-sm text-[var(--muted)]">12-month rainfall</div>
          <div className="mt-1 text-2xl font-semibold">{Math.round(yearRain)} mm</div>
        </div>
      </div>
      <section className="panel p-4">
        <div className="card-title">
          <span>Monthly rainfall</span>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart}>
              <CartesianGrid stroke="#d5dee8" vertical={false} />
              <XAxis dataKey="month" stroke="#5c6b7a" fontSize={11} interval={0} />
              <YAxis stroke="#5c6b7a" fontSize={12} />
              <Tooltip />
              <Legend />
              <Bar dataKey="typical" fill="#9db0c4" name="Typical mm" />
              <Bar dataKey="rainfall" fill="#f05514" name="Outlook mm" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="panel p-4">
        <div className="card-title">
          <span>Month by month</span>
        </div>
        <div className="hidden grid-cols-[minmax(0,1fr)_88px_88px_88px_56px] gap-2 border-b border-[var(--line)] pb-2 text-xs text-[var(--muted)] sm:grid">
          <span>Month</span>
          <span className="text-right">Outlook</span>
          <span className="text-right">Typical</span>
          <span className="text-right">Vs model</span>
          <span className="text-right">Temp</span>
        </div>
        <ul>
          {data.months.map((month) => (
            <li key={month.month} className="border-b border-[var(--line)] py-3 text-sm">
              <div className="flex items-start justify-between gap-3 sm:hidden">
                <div className="min-w-0">
                  <div className="font-bold">{month.label}</div>
                  <div className="text-xs text-[var(--muted)]">{month.basis === "seasonal" ? "Seasonal outlook" : `Typical ${data.typical_years}`}</div>
                </div>
                <div className="shrink-0 text-right font-semibold">{month.rainfall_mm == null ? "—" : `${month.rainfall_mm} mm`}</div>
              </div>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-[var(--muted)] sm:hidden">
                <span className="whitespace-nowrap">Typical {month.typical_rainfall_mm == null ? "—" : `${month.typical_rainfall_mm} mm`}</span>
                <span className="whitespace-nowrap">Vs model {anomalyText(month.rainfall_anomaly_mm)}</span>
                <span className="whitespace-nowrap">{displayTemp(month.temperature_c, units)}</span>
              </div>
              <div className="hidden grid-cols-[minmax(0,1fr)_88px_88px_88px_56px] items-center gap-2 sm:grid">
                <div>
                  <div className="font-bold">{month.label}</div>
                  <div className="text-xs text-[var(--muted)]">{month.basis === "seasonal" ? "Seasonal outlook" : `Typical ${data.typical_years}`}</div>
                </div>
                <div className="text-right font-semibold">{month.rainfall_mm == null ? "—" : `${month.rainfall_mm} mm`}</div>
                <div className="text-right text-[var(--muted)]">{month.typical_rainfall_mm == null ? "—" : `${month.typical_rainfall_mm} mm`}</div>
                <div className="text-right text-[var(--muted)]">{anomalyText(month.rainfall_anomaly_mm)}</div>
                <div className="text-right">{displayTemp(month.temperature_c, units)}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
