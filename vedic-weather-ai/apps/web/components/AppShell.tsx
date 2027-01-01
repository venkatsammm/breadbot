"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { apiGet, type Location } from "@/lib/api";
import { LocationContext } from "@/components/LocationContext";
import { formatLocal, type Units } from "@/lib/units";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/weather", label: "Live Weather" },
  { href: "/forecast", label: "Forecast & Events" },
  { href: "/predictions", label: "Predictions" },
  { href: "/map", label: "Global Map" },
  { href: "/rainfall", label: "Rainfall" },
  { href: "/cyclones", label: "Cyclones" },
  { href: "/satellite", label: "Satellite" },
  { href: "/research", label: "Research & Evidence" },
  { href: "/assistant", label: "AI Assistant" },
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
  const [alertText, setAlertText] = useState("Official warnings come from IMD, SACHET, or the relevant national agency.");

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
    apiGet<{ disclaimer: string; alerts: Array<{ headline?: string; event?: string }> }>(`/v1/weather/alerts?location_id=${locationId}`)
      .then((data) => {
        if (data.alerts?.length) setAlertText(data.alerts.map((item) => item.headline || item.event).filter(Boolean).join(" · "));
        else setAlertText(data.disclaimer);
      })
      .catch(() => setAlertText("Official warning feed unavailable. Follow the national meteorological agency."));
  }, [locationId]);

  const location = useMemo(
    () => locations.find((item) => item.id === locationId) || locations[0],
    [locations, locationId],
  );

  const filtered = locations.filter((item) => `${item.name} ${item.country}`.toLowerCase().includes(query.toLowerCase()));
  const localValue = selectedUtc.slice(0, 16);

  return (
    <LocationContext.Provider value={{ locationId, setLocationId, location, locations, selectedUtc, setSelectedUtc, units, setUnits, freshness, setFreshness }}>
      <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
        <aside className="border-b border-[var(--line)] bg-[#081422] p-5 lg:border-b-0 lg:border-r">
          <div className="mb-6">
            <div className="text-xs uppercase tracking-[0.22em] text-[var(--weather)]">Astro-meteorological console</div>
            <h1 className="mt-2 text-xl font-semibold">Vedic Weather AI</h1>
            <p className="mt-2 text-sm text-[var(--muted)]">One location. One timeline. Two evidence streams.</p>
          </div>
          <nav className="flex flex-wrap gap-1 lg:grid" aria-label="Primary">
            {NAV.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-2 text-sm ${active ? "bg-[#17304c] text-white" : "text-[var(--muted)] hover:bg-[#10243a]"}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>
        <div className="min-w-0">
          <header className="grid gap-3 border-b border-[var(--line)] px-5 py-4">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <label className="text-xs uppercase tracking-wide text-[var(--muted)]">
                  Location search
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
                    className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2 text-sm normal-case"
                  />
                </label>
                <label className="text-xs uppercase tracking-wide text-[var(--muted)]">
                  Location
                  <select
                    value={locationId}
                    onChange={(event) => setLocationId(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2 text-sm normal-case"
                  >
                    {(query ? filtered : locations).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}, {item.country}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs uppercase tracking-wide text-[var(--muted)]">
                  Time (UTC)
                  <input
                    type="datetime-local"
                    value={localValue}
                    onChange={(event) => setSelectedUtc(new Date(`${event.target.value}:00Z`).toISOString())}
                    className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2 text-sm normal-case"
                  />
                </label>
                <label className="text-xs uppercase tracking-wide text-[var(--muted)]">
                  Units
                  <select
                    value={units}
                    onChange={(event) => setUnits(event.target.value as Units)}
                    className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2 text-sm normal-case"
                  >
                    <option value="metric">Metric</option>
                    <option value="imperial">Imperial</option>
                  </select>
                </label>
              </div>
              <div className="text-sm text-[var(--muted)]">
                <div>{location ? `${formatLocal(selectedUtc, location.timezone)} · ${location.timezone}` : "Local time pending"}</div>
                <div className="mt-1 font-mono text-xs">Freshness {freshness || "waiting for source"}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="badge badge-weather">Operational weather</span>
              <span className="badge badge-astro">Astro context</span>
              <span className="badge badge-experimental">Experimental / not validated</span>
            </div>
          </header>
          <div className="border-b border-[var(--alert)] bg-[#2a1216] px-5 py-3 text-sm text-[#ffd0d0]" role="status">
            <span className="badge badge-official mr-2">Official alert posture</span>
            {alertText}
          </div>
          <main className="min-w-0 max-w-full overflow-x-hidden p-5">{children}</main>
        </div>
      </div>
    </LocationContext.Provider>
  );
}
