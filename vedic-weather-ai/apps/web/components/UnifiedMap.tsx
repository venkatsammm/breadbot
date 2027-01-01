"use client";

import { useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import type { Location } from "@/lib/api";
import { apiGet } from "@/lib/api";

const icon = L.divIcon({
  className: "",
  html: `<div style="width:12px;height:12px;border-radius:999px;background:#3ec7c2;border:2px solid #e7eef7;"></div>`,
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

type Layers = {
  weather: boolean;
  satellite: boolean;
  radar: boolean;
  cyclones: boolean;
  astro: boolean;
};

function Recenter({ location }: { location?: Location }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    if (location) map.setView([location.latitude, location.longitude], 5);
  }, [location, map]);
  return null;
}

export function UnifiedMap({
  locations,
  selected,
  onSelect,
  cyclones = [],
}: {
  locations: Location[];
  selected?: Location;
  onSelect: (id: string) => void;
  cyclones?: Array<{ id: string; name: string; latitude: number | null; longitude: number | null }>;
}) {
  const [layers, setLayers] = useState<Layers>({ weather: true, satellite: false, radar: true, cyclones: true, astro: true });
  const [radarUrl, setRadarUrl] = useState<string | null>(null);
  const satelliteDate = useMemo(() => new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10), []);

  useEffect(() => {
    if (!layers.radar) return;
    apiGet<{ host: string; frames: Array<{ path: string }> }>("/v1/map/radar")
      .then((data) => {
        const frame = data.frames[data.frames.length - 1];
        if (frame) setRadarUrl(`${data.host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`);
      })
      .catch(() => setRadarUrl(null));
  }, [layers.radar]);

  function toggle(key: keyof Layers) {
    setLayers((current) => ({ ...current, [key]: !current[key] }));
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Map layers">
        {[
          ["weather", "Weather markers"],
          ["satellite", "Satellite"],
          ["radar", "Radar"],
          ["cyclones", "Cyclone tracks"],
          ["astro", "Astro context"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => toggle(key as keyof Layers)}
            className={`rounded-lg px-3 py-2 text-xs ${layers[key as keyof Layers] ? "bg-[#17304c]" : "bg-[#10243a] text-[var(--muted)]"}`}
            aria-pressed={layers[key as keyof Layers]}
          >
            {label}
          </button>
        ))}
      </div>
      <MapContainer center={[20, 78]} zoom={3} className="h-[420px] w-full rounded-2xl" scrollWheelZoom>
        <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {layers.satellite ? (
          <TileLayer
            attribution="NASA GIBS"
            url={`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${satelliteDate}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`}
            opacity={0.75}
          />
        ) : null}
        {layers.radar && radarUrl ? <TileLayer attribution="RainViewer" url={radarUrl} opacity={0.55} /> : null}
        <Recenter location={selected} />
        {layers.weather
          ? locations.map((location) => (
              <Marker
                key={location.id}
                position={[location.latitude, location.longitude]}
                icon={icon}
                eventHandlers={{ click: () => onSelect(location.id) }}
              >
                <Popup>
                  {location.name}, {location.country}
                </Popup>
              </Marker>
            ))
          : null}
        {layers.cyclones
          ? cyclones
              .filter((item) => item.latitude != null && item.longitude != null)
              .map((item) => (
                <CircleMarker key={item.id} center={[item.latitude as number, item.longitude as number]} radius={7} pathOptions={{ color: "#ef6b6b" }}>
                  <Popup>{item.name} · official cyclone record</Popup>
                </CircleMarker>
              ))
          : null}
      </MapContainer>
      <div className="flex flex-wrap gap-3 text-xs text-[var(--muted)]">
        <span className="badge badge-weather">Operational weather locations</span>
        <span className="badge badge-alert">Official cyclone positions</span>
        {layers.astro ? <span className="badge badge-astro">Astro context is calculated for the selected place and time. Planets are not plotted as map pins.</span> : null}
      </div>
    </div>
  );
}
