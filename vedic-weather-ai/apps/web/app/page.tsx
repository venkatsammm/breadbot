"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { WorldMapLoader } from "@/components/WorldMapLoader";
import { ErrorBox, Loading, Metric } from "@/components/Status";

type Overview = {
  generated_at_utc: string;
  location: { name: string; country: string };
  weather: {
    current: Record<string, number | string | null>;
    source: { provider: string; dataset: string };
  };
  panchanga: {
    tithi: { name: string; paksha: string };
    nakshatra: { name: string; pada: number };
    yoga: { name: string };
    karana: { name: string };
    vara: { name: string };
    lunar_phase: { phase_name: string };
  };
  rule_matches: Array<{ rule_id: string; interpretation: string }>;
  alerts: { disclaimer: string; official_links: Array<{ name: string; url: string }> };
  cyclones?: { active: Array<{ name: string }>; events: Array<{ name: string }> };
  briefing?: {
    combined: { summary: string; operational_rainfall_mm: number | null; operational_source: string };
    modern: { summary: string };
    astro: { summary: string };
    disclaimer: string;
  };
  principles: string[];
};

export default function OverviewPage() {
  const { locationId, locations, location, setLocationId } = useLocationState();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    apiGet<Overview>(`/v1/overview?location_id=${locationId}`)
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, [locationId]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Loading overview…" />;

  const current = data.weather.current;
  return (
    <div className="grid gap-5">
      <div>
        <div className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">Global weather intelligence</div>
        <h2 className="mt-1 text-3xl font-semibold">{data.location.name}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Snapshot generated {data.generated_at_utc}. Weather source: {data.weather.source.provider}.
        </p>
      </div>
      {data.briefing ? (
        <div className="panel p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-weather">Modern meteorology</span>
            <span className="badge badge-astro">Vedic astronomy</span>
          </div>
          <h3 className="mt-3 font-medium">Combined briefing</h3>
          <p className="mt-3 text-sm leading-6">{data.briefing.combined.summary}</p>
          <p className="mt-3 text-sm text-[var(--muted)]">{data.briefing.disclaimer}</p>
        </div>
      ) : null}
      <div className="grid gap-4 md:grid-cols-4">
        <Metric label="Temperature" value={`${current.temperature_2m ?? "—"} °C`} hint="Meteorological observation" />
        <Metric label="Humidity" value={`${current.relative_humidity_2m ?? "—"} %`} />
        <Metric label="Pressure" value={`${current.pressure_msl ?? "—"} hPa`} />
        <Metric label="Wind" value={`${current.wind_speed_10m ?? "—"} km/h`} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <div className="panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-medium">Observation network</h3>
            <span className="badge badge-weather">Live locations</span>
          </div>
          <WorldMapLoader locations={locations} selected={location} onSelect={setLocationId} />
        </div>
        <div className="panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-medium">Panchanga snapshot</h3>
            <span className="badge badge-astro">Calculated, not interpreted as a warning</span>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-[var(--muted)]">Vara</dt><dd>{data.panchanga.vara.name}</dd></div>
            <div><dt className="text-[var(--muted)]">Tithi</dt><dd>{data.panchanga.tithi.name} · {data.panchanga.tithi.paksha}</dd></div>
            <div><dt className="text-[var(--muted)]">Nakshatra</dt><dd>{data.panchanga.nakshatra.name} pada {data.panchanga.nakshatra.pada}</dd></div>
            <div><dt className="text-[var(--muted)]">Yoga</dt><dd>{data.panchanga.yoga.name}</dd></div>
            <div><dt className="text-[var(--muted)]">Karana</dt><dd>{data.panchanga.karana.name}</dd></div>
            <div><dt className="text-[var(--muted)]">Lunar phase</dt><dd>{data.panchanga.lunar_phase.phase_name.replaceAll("_", " ")}</dd></div>
          </dl>
          <div className="mt-5">
            <h4 className="text-sm font-medium">Active research-rule matches</h4>
            {data.rule_matches.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--muted)]">No configured hypothesis matched this timestamp.</p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {data.rule_matches.map((rule) => (
                  <li key={rule.rule_id} className="rounded-lg bg-[#10243a] p-3">
                    <div className="font-mono text-xs text-[var(--astro)]">{rule.rule_id}</div>
                    <div className="mt-1 text-[var(--muted)]">{rule.interpretation}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="panel p-5">
          <h3 className="font-medium">Official warning posture</h3>
          <p className="mt-2 text-sm text-[var(--muted)]">{data.alerts.disclaimer}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.alerts.official_links.map((link) => (
              <a key={link.name} href={link.url} target="_blank" rel="noreferrer" className="badge badge-alert">
                {link.name}
              </a>
            ))}
          </div>
        </div>
        <div className="panel p-5">
          <h3 className="font-medium">Cyclone catalog</h3>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {data.cyclones ? `${data.cyclones.active.length} current GDACS events and ${data.cyclones.events.length} events in the last 60 days.` : "Cyclone records load from GDACS and NOAA NHC."}
          </p>
          <a href="/cyclones" className="mt-3 inline-flex badge badge-alert">Open cyclone workstation</a>
        </div>
      </div>
      <div className="panel p-5">
        <h3 className="font-medium">Product principles</h3>
        <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
          {data.principles.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </div>
    </div>
  );
}
