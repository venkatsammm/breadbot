"use client";

import { useLocationState } from "@/components/LocationContext";
import { WeatherIcon } from "@/components/WeatherIcon";
import { conditionKind } from "@/lib/conditions";
import { displayTemp, localHourKey, zonedLocalToUtc } from "@/lib/units";

type WeatherPoint = {
  time: string;
  temperature_2m: number | null;
  precipitation: number | null;
  precipitation_probability: number | null;
  cloud_cover?: number | null;
};

type AstroEvent = { timestamp_utc: string; kind: string; label: string };

function hourLabel(time: string) {
  const stamp = time.includes("T") ? time.slice(11, 16) : time;
  const hour = Number(stamp.slice(0, 2));
  if (!Number.isFinite(hour)) return stamp;
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 || 12;
  return `${twelve} ${suffix}`;
}

export function ForecastTimeline({
  weather,
  events,
}: {
  weather: WeatherPoint[];
  events: AstroEvent[];
}) {
  void events;
  const { selectedUtc, setSelectedUtc, units, location } = useLocationState();
  const timeZone = location?.timezone || "UTC";
  const selectedHour = localHourKey(selectedUtc, timeZone);

  return (
    <section className="panel min-w-0 max-w-full overflow-hidden p-4" aria-label="Hourly weather">
      <div className="card-title">
        <span>Hourly weather</span>
      </div>
      <div className="mt-3 max-w-full overflow-x-auto">
        <div className="flex w-max">
          {weather.slice(0, 24).map((point) => {
            const active = point.time.slice(0, 13) === selectedHour;
            return (
              <button
                key={point.time}
                type="button"
                onClick={() => setSelectedUtc(zonedLocalToUtc(point.time, timeZone))}
                className={`w-[76px] px-1 py-2 text-center ${active ? "bg-[#fff4ee]" : "bg-white"}`}
                aria-pressed={active}
              >
                <div className="text-xs font-semibold">{hourLabel(point.time)}</div>
                <div className="mt-1 flex justify-center">
                  <WeatherIcon kind={conditionKind(null, point.cloud_cover, point.precipitation)} size={36} />
                </div>
                <div className="mt-1 text-lg font-bold">{displayTemp(point.temperature_2m, units)}</div>
                <div className="mt-1 text-xs text-[var(--muted)]">
                  {point.precipitation_probability == null ? (point.precipitation == null ? "—" : `${point.precipitation} mm`) : `${point.precipitation_probability}%`}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
