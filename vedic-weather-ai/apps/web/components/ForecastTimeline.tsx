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
  void events;
  const { selectedUtc, setSelectedUtc, units } = useLocationState();
  const selectedHour = selectedUtc.slice(0, 13);

  return (
    <section className="panel min-w-0 max-w-full overflow-hidden p-4" aria-label="Unified forecast timeline">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Forecast and event timeline</h3>
        <span className="text-xs text-[var(--muted)]">Select an hour</span>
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
    </section>
  );
}
