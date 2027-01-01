"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { AstroContextStrip } from "@/components/AstroContextStrip";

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

export function AstroStripLoader() {
  const { locationId, selectedUtc } = useLocationState();
  const [data, setData] = useState<Timeline | null>(null);

  useEffect(() => {
    apiGet<Timeline>(`/v1/timeline?location_id=${locationId}&datetime=${encodeURIComponent(selectedUtc)}&hours=12`)
      .then(setData)
      .catch(() => setData(null));
  }, [locationId, selectedUtc]);

  if (!data) return null;
  return <AstroContextStrip panchanga={data.astro.panchanga} timestamp={data.selected_utc} convention={data.astro.calculation.convention} />;
}
