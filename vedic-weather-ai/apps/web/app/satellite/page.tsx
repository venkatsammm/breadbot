"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { apiGet, mediaUrl } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { PredictionLoader } from "@/components/PredictionLoader";
import { ErrorBox, Loading } from "@/components/Status";

type Layer = { id: string; label: string; layer: string };
type Meta = {
  location: { name: string };
  provider: string;
  layer: string;
  requested_date: string;
  image_date: string;
  retrieved_at_utc: string;
  note: string;
};

export default function SatellitePage() {
  const { locationId, location } = useLocationState();
  const [layers, setLayers] = useState<Layer[]>([]);
  const [layer, setLayer] = useState("true_color");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState("");
  const [stamp, setStamp] = useState(0);

  useEffect(() => {
    apiGet<{ layers: Layer[] }>("/v1/satellite/layers")
      .then((data) => setLayers(data.layers))
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    setMeta(null);
    setError("");
    setStamp(Date.now());
    apiGet<Meta>(`/v1/satellite/meta?location_id=${locationId}&layer=${layer}`)
      .then(setMeta)
      .catch((err: Error) => setError(err.message));
  }, [locationId, layer]);

  if (error) return <ErrorBox message={error} />;
  if (!meta) return <Loading label="Loading satellite imagery…" />;

  return (
    <div className="grid gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="badge badge-weather">Observational imagery</span>
          <h2 className="mt-2 text-3xl font-semibold">Satellite · {meta.location.name || location?.name}</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {meta.provider} · {meta.layer}. Image date {meta.image_date}. Retrieved {meta.retrieved_at_utc}.
          </p>
        </div>
        <select
          value={layer}
          onChange={(event) => setLayer(event.target.value)}
          className="rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2 text-sm"
        >
          {layers.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      <div className="panel overflow-hidden p-4">
        <Image
          src={mediaUrl(`/v1/satellite/image?location_id=${locationId}&layer=${layer}&t=${stamp}`)}
          alt={`${meta.layer} over ${meta.location.name}`}
          width={1200}
          height={800}
          unoptimized
          className="h-auto w-full rounded-xl"
        />
      </div>
      <PredictionLoader />
      <div className="panel p-5 text-sm text-[var(--muted)]">{meta.provider} · {meta.layer} · {meta.image_date}</div>
    </div>
  );
}
