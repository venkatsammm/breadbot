"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { apiGet, type Location } from "@/lib/api";
import { LocationContext } from "@/components/LocationContext";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/weather", label: "Live Weather" },
  { href: "/rainfall", label: "Rainfall" },
  { href: "/analysis", label: "Analysis" },
  { href: "/alerts", label: "Alerts" },
  { href: "/cyclones", label: "Cyclones" },
  { href: "/satellite", label: "Satellite" },
  { href: "/astro", label: "Astro Engine" },
  { href: "/research", label: "Research Lab" },
  { href: "/verification", label: "Verification" },
  { href: "/predictions", label: "Predictions" },
  { href: "/assistant", label: "AI Assistant" },
  { href: "/reports", label: "Reports" },
  { href: "/settings", label: "Settings" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [locations, setLocations] = useState<Location[]>([]);
  const [locationId, setLocationId] = useState("chennai");
  const [utc, setUtc] = useState("");

  useEffect(() => {
    apiGet<{ locations: Location[] }>("/v1/locations")
      .then((data) => setLocations(data.locations))
      .catch(() => setLocations([]));
    apiGet<{ default_location?: string }>("/v1/settings")
      .then((settings) => {
        if (settings.default_location) setLocationId(settings.default_location);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const tick = () => setUtc(new Date().toISOString().replace(".000Z", "Z"));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const location = useMemo(
    () => locations.find((item) => item.id === locationId) || locations[0],
    [locations, locationId],
  );

  return (
    <LocationContext.Provider value={{ locationId, setLocationId, location, locations }}>
      <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
        <aside className="border-b border-[var(--line)] bg-[#081422] p-5 lg:border-b-0 lg:border-r">
          <div className="mb-6">
            <div className="text-xs uppercase tracking-[0.22em] text-[var(--weather)]">Research workstation</div>
            <h1 className="mt-2 text-xl font-semibold">Vedic Weather AI</h1>
            <p className="mt-2 text-sm text-[var(--muted)]">Two knowledge systems. One measurable framework.</p>
          </div>
          <nav className="flex flex-wrap gap-1 lg:grid">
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
        <div>
          <header className="flex flex-col gap-3 border-b border-[var(--line)] px-5 py-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs uppercase tracking-wide text-[var(--muted)]">Location</label>
              <select
                value={locationId}
                onChange={(event) => setLocationId(event.target.value)}
                className="rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2 text-sm"
              >
                {locations.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}, {item.country}
                  </option>
                ))}
              </select>
              <span className="badge badge-weather">Operational weather</span>
              <span className="badge badge-astro">Experimental astro</span>
            </div>
            <div className="font-mono text-sm text-[var(--muted)]">UTC {utc}</div>
          </header>
          <div className="border-b border-[var(--line)] bg-[#1a140c] px-5 py-3 text-sm text-[#f0d7ad]">
            Astro-derived signals are research hypotheses. Emergency decisions must follow official meteorological warnings from IMD, SACHET, or the relevant national agency.
          </div>
          <main className="p-5">{children}</main>
        </div>
      </div>
    </LocationContext.Provider>
  );
}
