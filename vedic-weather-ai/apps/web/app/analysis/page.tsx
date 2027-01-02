"use client";

import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox, Loading, Metric } from "@/components/Status";

type Analysis = {
  location: { name: string };
  variable: string;
  start_date: string;
  end_date: string;
  summary: { count: number; min: number | null; max: number | null; mean: number | null };
  series: Array<{ date: string; value: number | null }>;
  source: { provider: string; dataset: string };
  units?: string | null;
};

const VARIABLES = [
  { id: "temperature", label: "Temperature" },
  { id: "wind", label: "Wind" },
  { id: "pressure", label: "Pressure" },
];

export default function AnalysisPage() {
  const { locationId, location } = useLocationState();
  const [variable, setVariable] = useState("temperature");
  const [data, setData] = useState<Analysis | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    apiGet<Analysis>(`/v1/weather/${variable}?location_id=${locationId}`)
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, [locationId, variable]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Loading historical analysis…" />;

  const chart = data.series.filter((item) => item.value != null).map((item) => ({ date: item.date.slice(5), value: item.value }));

  return (
    <div className="grid gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="badge badge-weather">Historical meteorology</span>
          <h2 className="mt-2 text-3xl font-semibold">Analysis · {data.location.name || location?.name}</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {data.start_date} to {data.end_date}. Source {data.source.provider} / {data.source.dataset}.
          </p>
        </div>
        <div className="flex gap-2">
          {VARIABLES.map((item) => (
            <button
              key={item.id}
              onClick={() => setVariable(item.id)}
              className={`rounded-lg px-3 py-2 text-sm ${variable === item.id ? "bg-[#fff4ee]" : "bg-[#f3f6fa] text-[var(--muted)]"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <Metric label="Days" value={String(data.summary.count)} />
        <Metric label="Minimum" value={`${data.summary.min ?? "—"} ${data.units || ""}`} />
        <Metric label="Mean" value={`${data.summary.mean ?? "—"} ${data.units || ""}`} />
        <Metric label="Maximum" value={`${data.summary.max ?? "—"} ${data.units || ""}`} />
      </div>
      <div className="panel p-4">
        <h3 className="mb-3 font-medium">{VARIABLES.find((item) => item.id === variable)?.label} series</h3>
        <div className="h-80">
          <ResponsiveContainer>
            <LineChart data={chart}>
              <CartesianGrid stroke="#e2e8f0" />
              <XAxis dataKey="date" hide />
              <YAxis stroke="#6b7280" domain={["auto", "auto"]} />
              <Tooltip />
              <Line type="monotone" dataKey="value" stroke="#f05514" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
