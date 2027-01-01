"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { UnifiedMapLoader } from "@/components/UnifiedMapLoader";
import { ForecastTimeline } from "@/components/ForecastTimeline";
import { UnifiedInsightCard } from "@/components/UnifiedInsightCard";
import { AstroContextStrip } from "@/components/AstroContextStrip";
import { ErrorBox, Loading, Metric } from "@/components/Status";
import { formatRain, formatTemp, formatWind } from "@/lib/units";

type Timeline = {
  selected_utc: string;
  weather: {
    current: Record<string, number | string | null>;
    hourly: Array<{ time: string; temperature_2m: number | null; precipitation: number | null; precipitation_probability: number | null }>;
    source: { provider: string; retrieved_at_utc?: string };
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
    calculation: { convention: string; engine: { name: string; version: string } };
  };
  evidence: { label: string; note: string };
};

type Overview = {
  location: { name: string };
  alerts: { disclaimer: string; official_links: Array<{ name: string; url: string }> };
  cyclones?: { events: Array<{ id: string; name: string; latitude: number | null; longitude: number | null }> };
  briefing?: { modern: { summary: string }; astro: { summary: string }; combined: { operational_source: string } };
};

export default function OverviewPage() {
  const { locationId, locations, location, setLocationId, selectedUtc, units, setFreshness } = useLocationState();
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setTimeline(null);
    setError("");
    Promise.all([
      apiGet<Timeline>(`/v1/timeline?location_id=${locationId}&datetime=${encodeURIComponent(selectedUtc)}`),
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
  if (!timeline || !overview) return <Loading label="Loading unified overview…" />;

  const current = timeline.weather.current;
  const selectedHour = timeline.weather.hourly.find((point) => point.time.slice(0, 13) === timeline.selected_utc.slice(0, 13));
  return (
    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.9fr)]">
      <div className="grid min-w-0 gap-5">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">Unified overview</div>
          <h2 className="mt-1 text-3xl font-semibold">{overview.location.name}</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Weather source {timeline.weather.source.provider}. Selected time {timeline.selected_utc}.
          </p>
        </div>
        <div>
          <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">Current conditions</div>
          <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-4">
            <Metric label="Temperature" value={formatTemp(current.temperature_2m as number, units)} hint="Operational observation" />
            <Metric label="Feels like" value={formatTemp(current.apparent_temperature as number, units)} />
            <Metric label="Humidity" value={`${current.relative_humidity_2m ?? "—"} %`} />
            <Metric label="Wind" value={formatWind(current.wind_speed_10m as number, units)} />
            <Metric label="Pressure" value={`${current.pressure_msl ?? "—"} hPa`} />
            <Metric label="Precipitation" value={formatRain(current.precipitation as number, units)} />
            <Metric label="Visibility" value={current.visibility == null ? "—" : `${current.visibility} m`} />
            <Metric label="Cloud cover" value={`${current.cloud_cover ?? "—"} %`} />
          </div>
        </div>
        {selectedHour ? (
          <div className="panel p-4">
            <div className="text-xs uppercase tracking-wide text-[var(--muted)]">Selected hour forecast</div>
            <div className="mt-2 text-sm">
              {selectedHour.time}: {formatTemp(selectedHour.temperature_2m, units)}, rain {formatRain(selectedHour.precipitation, units)}
              {selectedHour.precipitation_probability == null ? "" : `, probability ${selectedHour.precipitation_probability}%`}.
            </div>
          </div>
        ) : null}
        <div className="panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-medium">Shared map</h3>
            <span className="badge badge-weather">Weather and context layers</span>
          </div>
          <UnifiedMapLoader
            locations={locations}
            selected={location}
            onSelect={setLocationId}
            cyclones={overview.cyclones?.events || []}
          />
        </div>
        <ForecastTimeline weather={timeline.weather.hourly} events={timeline.astro.events} />
      </div>
      <div className="grid gap-5 self-start">
        <UnifiedInsightCard
          insight={{
            weather: overview.briefing?.modern.summary || "Weather outlook unavailable.",
            astro: overview.briefing?.astro.summary || "Astro context unavailable.",
            evidence: `${timeline.evidence.label}. ${timeline.evidence.note}`,
            provenance: `Source ${timeline.weather.source.provider}. Astro engine ${timeline.astro.calculation.engine.name} ${timeline.astro.calculation.engine.version}. Issued for ${timeline.selected_utc}.`,
          }}
        />
        <AstroContextStrip
          panchanga={timeline.astro.panchanga}
          timestamp={timeline.selected_utc}
          convention={timeline.astro.calculation.convention}
        />
        <div className="panel p-5">
          <h3 className="font-medium">Official sources</h3>
          <p className="mt-2 text-sm text-[var(--muted)]">{overview.alerts.disclaimer}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {overview.alerts.official_links.map((link) => (
              <a key={link.name} href={link.url} target="_blank" rel="noreferrer" className="badge badge-alert">
                {link.name}
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
