"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { UnifiedMapLoader } from "@/components/UnifiedMapLoader";
import { AstroContextStrip } from "@/components/AstroContextStrip";
import { ErrorBox, Loading } from "@/components/Status";

type Timeline = {
  selected_utc: string;
  astro: {
    panchanga: {
      tithi: { name: string; paksha: string };
      nakshatra: { name: string; pada: number };
      yoga: { name: string };
      lunar_phase: { phase_name: string };
      vara: { name: string };
    };
    calculation: { convention: string };
  };
};

export default function MapPage() {
  const { locationId, locations, location, setLocationId, selectedUtc, setFreshness } = useLocationState();
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [cyclones, setCyclones] = useState<Array<{ id: string; name: string; latitude: number | null; longitude: number | null }>>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    setTimeline(null);
    Promise.all([
      apiGet<Timeline>(`/v1/timeline?location_id=${locationId}&datetime=${encodeURIComponent(selectedUtc)}`),
      apiGet<{ events: Array<{ id: string; name: string; latitude: number | null; longitude: number | null }> }>("/v1/cyclones/history?days=60"),
    ])
      .then(([nextTimeline, catalog]) => {
        setTimeline(nextTimeline);
        setCyclones(catalog.events || []);
        setFreshness(nextTimeline.selected_utc);
      })
      .catch((err: Error) => setError(err.message));
  }, [locationId, selectedUtc, setFreshness]);

  if (error) return <ErrorBox message={error} />;
  if (!timeline) return <Loading label="Loading global map…" />;

  return (
    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.8fr)]">
      <div className="panel min-w-0 p-4">
        <h2 className="text-3xl font-semibold">Global map</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">Weather layers, radar, satellite, and official cyclone positions share one canvas. Astro context stays in the side panel.</p>
        <div className="mt-4">
          <UnifiedMapLoader locations={locations} selected={location} onSelect={setLocationId} cyclones={cyclones} />
        </div>
      </div>
      <div className="grid gap-4 self-start">
        <AstroContextStrip panchanga={timeline.astro.panchanga} timestamp={timeline.selected_utc} convention={timeline.astro.calculation.convention} />
        <div className="panel p-5 text-sm text-[var(--muted)]">
          Selected location: {location?.name}. Click a weather marker to update every widget. Cyclone markers are official agency records.
        </div>
      </div>
    </div>
  );
}
