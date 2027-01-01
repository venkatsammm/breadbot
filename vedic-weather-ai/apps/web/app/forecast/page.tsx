"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ForecastTimeline } from "@/components/ForecastTimeline";
import { AstroContextStrip } from "@/components/AstroContextStrip";
import { UnifiedInsightCard } from "@/components/UnifiedInsightCard";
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
  if (!data) return <Loading label="Loading forecast and Panchanga events…" />;

  const selectedHour = data.weather.hourly.find((point) => point.time.slice(0, 13) === data.selected_utc.slice(0, 13));
  const phase = data.astro.panchanga.lunar_phase.phase_name.replaceAll("_", " ");

  return (
    <div className="grid min-w-0 gap-5">
      <div>
        <span className="badge badge-weather">Operational outlook</span>
        <h2 className="mt-2 text-3xl font-semibold">Forecast & events · {location?.name}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">{data.disclaimer}</p>
      </div>
      <UnifiedInsightCard
        insight={{
          weather: selectedHour
            ? `Selected hour ${selectedHour.time} from ${data.weather.source.provider}: ${selectedHour.temperature_2m ?? "—"} °C, rain ${selectedHour.precipitation ?? "—"} mm${selectedHour.precipitation_probability == null ? "" : `, probability ${selectedHour.precipitation_probability}%`}. Daily rainfall starts at ${data.weather.daily.precipitation_sum?.[0] ?? "—"} mm.`
            : `No hourly forecast is available for ${data.selected_utc}. Daily rainfall starts at ${data.weather.daily.precipitation_sum?.[0] ?? "—"} mm.`,
          astro: `${data.astro.panchanga.vara.name}, ${data.astro.panchanga.tithi.paksha} ${data.astro.panchanga.tithi.name}, ${data.astro.panchanga.nakshatra.name} pada ${data.astro.panchanga.nakshatra.pada}, yoga ${data.astro.panchanga.yoga.name}${data.astro.panchanga.karana ? `, karana ${data.astro.panchanga.karana.name}` : ""}, lunar phase ${phase}.`,
          evidence: `${data.evidence.label}. ${data.evidence.note}`,
          provenance: `Selected ${data.selected_utc}. ${data.astro.calculation.convention}`,
        }}
      />
      <AstroContextStrip panchanga={data.astro.panchanga} timestamp={data.selected_utc} convention={data.astro.calculation.convention} />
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
      <div className="panel p-5">
        <h3 className="font-medium">Registered research rules at this time</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">Matches are hypotheses for later testing.</p>
        <ul className="mt-3 space-y-2 text-sm">
          {data.astro.rule_matches.map((rule) => (
            <li key={rule.rule_id} className="rounded-lg bg-[#10243a] p-3">
              <div className="font-mono text-xs text-[#c4b5fd]">{rule.rule_id}</div>
              <div className="mt-1 text-[var(--muted)]">{rule.interpretation}</div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
