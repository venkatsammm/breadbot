"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { apiGet, type Location } from "@/lib/api";
import { LocationContext } from "@/components/LocationContext";
import { displayTemp, formatLocal, localDateTimeValue, zonedLocalToUtc, type Units } from "@/lib/units";

const NAV = [
  { href: "/", label: "Today" },
  { href: "/weather", label: "Hourly" },
  { href: "/forecast", label: "10-day" },
  { href: "/year", label: "Year" },
  { href: "/map", label: "Radar" },
  { href: "/predictions", label: "Prediction" },
  { href: "/rainfall", label: "Rainfall" },
  { href: "/cyclones", label: "Cyclones" },
  { href: "/satellite", label: "Satellite" },
  { href: "/research", label: "Research" },
  { href: "/assistant", label: "Assistant" },
  { href: "/reports", label: "Reports" },
  { href: "/settings", label: "Settings" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [locations, setLocations] = useState<Location[]>([]);
  const [locationId, setLocationId] = useState("chennai");
  const [query, setQuery] = useState("");
  const [selectedUtc, setSelectedUtc] = useState(() => new Date().toISOString());
  const [units, setUnits] = useState<Units>("metric");
  const [freshness, setFreshness] = useState("");
  const [headerTemp, setHeaderTemp] = useState<number | null>(null);

  useEffect(() => {
    apiGet<{ locations: Location[] }>("/v1/locations")
      .then((data) => setLocations(data.locations))
      .catch(() => setLocations([]));
    apiGet<{ default_location?: string }>("/v1/settings")
      .then((settings) => {
        if (settings.default_location) setLocationId(settings.default_location);
      })
      .catch(() => undefined);
    const stored = window.localStorage.getItem("vwa_units");
    if (stored === "imperial" || stored === "metric") setUnits(stored);
  }, []);

  useEffect(() => {
    window.localStorage.setItem("vwa_units", units);
  }, [units]);

  useEffect(() => {
    apiGet<{ weather: { current?: { temperature_2m?: number | null } } }>(`/v1/timeline?location_id=${locationId}&hours=1`)
      .then((data) => setHeaderTemp(data.weather.current?.temperature_2m ?? null))
      .catch(() => setHeaderTemp(null));
  }, [locationId]);

  const location = useMemo(
    () => locations.find((item) => item.id === locationId) || locations[0],
    [locations, locationId],
  );

  const filtered = locations.filter((item) => `${item.name} ${item.country}`.toLowerCase().includes(query.toLowerCase()));
  const timeZone = location?.timezone || "UTC";
  const localValue = localDateTimeValue(selectedUtc, timeZone);
  const place = location ? `${location.name}${location.region ? `, ${location.region}` : ""}` : "Chennai, Tamil Nadu";

  return (
    <LocationContext.Provider value={{ locationId, setLocationId, location, locations, selectedUtc, setSelectedUtc, units, setUnits, freshness, setFreshness }}>
      <div className="min-h-screen">
        <header className="bg-[#1b1b1b] text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="inline-block h-7 w-7 rounded-full bg-[#f05514]" aria-hidden="true" />
              Vedic Weather
            </Link>
            <div className="hidden text-sm text-white/90 sm:block">
              {place} {headerTemp == null ? "" : displayTemp(headerTemp, units)}
            </div>
            <label className="min-w-[180px] flex-1">
              <span className="sr-only">Search city or country</span>
              <input
                value={query}
                onChange={(event) => {
                  const next = event.target.value;
                  setQuery(next);
                  const matches = locations.filter((item) => `${item.name} ${item.country}`.toLowerCase().includes(next.toLowerCase()));
                  if (next.trim() && matches.length === 1) setLocationId(matches[0].id);
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  const matches = locations.filter((item) => `${item.name} ${item.country}`.toLowerCase().includes(query.toLowerCase()));
                  if (matches[0]) setLocationId(matches[0].id);
                }}
                placeholder="Search city or country"
                className="w-full rounded-full border-0 bg-white px-4 py-2 text-sm text-[#1c1c1c]"
              />
            </label>
            <select
              aria-label="Location"
              value={locationId}
              onChange={(event) => setLocationId(event.target.value)}
              className="max-w-[180px] rounded-full bg-white px-3 py-2 text-sm text-[#1c1c1c]"
            >
              {(query ? filtered : locations).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}, {item.country}
                </option>
              ))}
            </select>
            <select
              aria-label="Units"
              value={units}
              onChange={(event) => setUnits(event.target.value as Units)}
              className="rounded-full bg-white px-3 py-2 text-sm text-[#1c1c1c]"
            >
              <option value="metric">°C</option>
              <option value="imperial">°F</option>
            </select>
          </div>
        </header>
        <div className="border-b border-[#d5dee8] bg-[#eef3f8]">
          <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4" aria-label="Primary">
            {NAV.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap px-3 py-3 text-xs font-semibold uppercase tracking-wide ${active ? "border-b-2 border-[#f05514] text-[#1c1c1c]" : "text-[#5b6775]"}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 pt-4 text-sm text-[var(--muted)]">
          <label className="flex items-center gap-2">
            Time
            <input
              type="datetime-local"
              value={localValue}
              onChange={(event) => setSelectedUtc(zonedLocalToUtc(event.target.value, timeZone))}
              className="rounded-md border border-[var(--line)] bg-white px-2 py-1 text-sm text-[var(--text)]"
            />
          </label>
          <div>{freshness ? `Updated ${formatLocal(freshness, timeZone)}` : "Loading latest weather"}</div>
        </div>
        <main className="mx-auto min-w-0 max-w-6xl px-4 py-4">{children}</main>
      </div>
    </LocationContext.Provider>
  );
}
