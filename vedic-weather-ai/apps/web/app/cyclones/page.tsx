"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { CycloneMapLoader } from "@/components/CycloneMapLoader";
import { AstroStripLoader } from "@/components/AstroStripLoader";
import { ErrorBox, Loading, Metric } from "@/components/Status";

type CycloneEvent = {
  id: string;
  name: string;
  title?: string;
  alert_level?: string;
  is_current: boolean;
  source_agency?: string;
  from_date?: string;
  to_date?: string;
  latitude: number | null;
  longitude: number | null;
  max_wind_kmh?: number | null;
  severity_text?: string | null;
  report_url?: string | null;
};

type Catalog = {
  active: CycloneEvent[];
  events: CycloneEvent[];
  nhc_active: Array<{ name?: string; classification?: string }>;
  disclaimer: string;
  source: { provider: string; retrieved_at_utc: string };
};

type Track = {
  points: Array<{ timestamp?: string; latitude: number; longitude: number; label?: string }>;
  note?: string;
};

export default function CyclonesPage() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [selected, setSelected] = useState<CycloneEvent | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<Catalog>("/v1/cyclones/history?days=180")
      .then((data) => {
        setCatalog(data);
        setSelected(data.active[0] || data.events[0] || null);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!selected) return;
    setTrack(null);
    apiGet<Track>(`/v1/cyclones/${selected.id}/track`)
      .then(setTrack)
      .catch(() => setTrack({ points: [] }));
  }, [selected]);

  if (error) return <ErrorBox message={error} />;
  if (!catalog) return <Loading label="Loading tropical cyclone catalog…" />;

  return (
    <div className="grid gap-5">
      <div>
        <span className="badge badge-alert">Official agency records</span>
        <h2 className="mt-2 text-3xl font-semibold">Cyclones</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Source {catalog.source.provider}. Retrieved {catalog.source.retrieved_at_utc}. {catalog.disclaimer}
        </p>
      </div>
      <p className="text-sm text-[var(--muted)]">Official storm records dominate this screen. Astro context below is a research annotation and cannot generate or modify a cyclone warning.</p>
      <AstroStripLoader />
      <div className="grid gap-4 md:grid-cols-3">
        <Metric label="Current GDACS events" value={String(catalog.active.length)} />
        <Metric label="Events in window" value={String(catalog.events.length)} hint="Last 180 days" />
        <Metric label="NHC active storms" value={String(catalog.nhc_active.length)} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
        <div className="panel max-h-[520px] overflow-y-auto p-4">
          <h3 className="mb-3 font-medium">Event list</h3>
          <ul className="space-y-2">
            {catalog.events.map((event) => (
              <li key={event.id}>
                <button
                  onClick={() => setSelected(event)}
                  className={`w-full rounded-lg px-3 py-3 text-left text-sm ${selected?.id === event.id ? "bg-[#17304c]" : "bg-[#10243a]"}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{event.name}</span>
                    <span className="text-xs uppercase text-[var(--muted)]">{event.alert_level || "n/a"}</span>
                  </div>
                  <div className="mt-1 text-xs text-[var(--muted)]">
                    {event.from_date?.slice(0, 10)} → {event.to_date?.slice(0, 10)} · {event.source_agency || "GDACS"}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid gap-4">
          {selected ? (
            <>
              <div className="panel p-4">
                <h3 className="font-medium">{selected.title || selected.name}</h3>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  {selected.severity_text || "No severity text supplied."} Wind {selected.max_wind_kmh ?? "—"} km/h.
                </p>
                {selected.report_url ? (
                  <a href={selected.report_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex badge badge-alert">
                    Agency report
                  </a>
                ) : null}
              </div>
              <div className="panel p-4">
                <CycloneMapLoader
                  key={selected.id}
                  points={track?.points || []}
                  fallback={{ latitude: selected.latitude, longitude: selected.longitude }}
                  name={selected.name}
                />
                <p className="mt-3 text-sm text-[var(--muted)]">
                  {track ? `${track.points.length} GDACS track points.` : "Loading track…"} {track?.note}
                </p>
              </div>
            </>
          ) : (
            <div className="panel p-5 text-sm text-[var(--muted)]">No cyclone events were returned for this window.</div>
          )}
        </div>
      </div>
    </div>
  );
}
