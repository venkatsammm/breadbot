"use client";

import { useLocationState } from "@/components/LocationContext";
import { formatRain, formatTemp } from "@/lib/units";

type WeatherPoint = {
  time: string;
  temperature_2m: number | null;
  precipitation: number | null;
  precipitation_probability: number | null;
};

type AstroEvent = { timestamp_utc: string; kind: string; label: string };

export function ForecastTimeline({
  weather,
  events,
}: {
  weather: WeatherPoint[];
  events: AstroEvent[];
}) {
  const { selectedUtc, setSelectedUtc, units } = useLocationState();
  const selectedHour = selectedUtc.slice(0, 13);

  return (
    <section className="panel min-w-0 max-w-full overflow-hidden p-4" aria-label="Unified forecast timeline">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Forecast and event timeline</h3>
        <span className="text-xs text-[var(--muted)]">Overlap is temporal only. Astro events are not weather causes.</span>
      </div>
      <div className="mt-4 max-w-full overflow-x-auto">
        <div className="flex w-max gap-2">
          {weather.map((point) => {
            const active = point.time.slice(0, 13) === selectedHour || point.time.startsWith(selectedHour);
            return (
              <button
                key={point.time}
                type="button"
                onClick={() => setSelectedUtc(new Date(point.time).toISOString())}
                className={`w-24 rounded-xl border px-2 py-3 text-left text-xs ${active ? "border-[var(--weather)] bg-[#17304c]" : "border-[var(--line)] bg-[#10243a]"}`}
                aria-pressed={active}
              >
                <div className="text-[var(--muted)]">{point.time.slice(11, 16) || point.time.slice(5, 16)}</div>
                <div className="mt-2 font-medium">{formatTemp(point.temperature_2m, units)}</div>
                <div className="mt-1 text-[var(--weather)]">{formatRain(point.precipitation, units)}</div>
                <div className="mt-1 text-[var(--muted)]">{point.precipitation_probability == null ? "prob —" : `${point.precipitation_probability}%`}</div>
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-4">
        <div className="text-xs uppercase tracking-wide text-[#c4b5fd]">Astro and Panchanga track</div>
        {events.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">No tithi or nakshatra transition falls in this window.</p>
        ) : (
          <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {events.map((event) => (
              <li key={`${event.kind}-${event.timestamp_utc}`}>
                <button
                  type="button"
                  onClick={() => setSelectedUtc(event.timestamp_utc)}
                  className="rounded-lg border border-dashed border-[rgba(139,124,246,0.55)] bg-[#161433] px-3 py-2 text-left text-xs"
                  title="Calculated astronomical transition. Not a weather forecast."
                >
                  <div className="text-[#c4b5fd]">{event.kind}</div>
                  <div className="mt-1">{event.label}</div>
                  <div className="mt-1 font-mono text-[var(--muted)]">{event.timestamp_utc.slice(5, 16)}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
