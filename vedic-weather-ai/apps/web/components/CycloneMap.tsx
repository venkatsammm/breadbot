"use client";

import { useEffect } from "react";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";

const icon = L.divIcon({
  className: "",
  html: `<div style="width:14px;height:14px;border-radius:999px;background:#ef6b6b;border:2px solid #e7eef7;"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

export type CyclonePoint = {
  timestamp?: string | null;
  latitude: number;
  longitude: number;
  label?: string | null;
};

function Recenter({ center, line }: { center: [number, number]; line: [number, number][] }) {
  const map = useMap();
  const latitude = center[0];
  const longitude = center[1];
  const lineKey = line.map((point) => point.join(",")).join("|");
  useEffect(() => {
    const points = lineKey
      ? lineKey.split("|").map((pair) => pair.split(",").map(Number) as [number, number])
      : [];
    if (points.length > 1) {
      map.fitBounds(points, { padding: [28, 28], maxZoom: 6 });
      return;
    }
    map.setView([latitude, longitude], 4);
  }, [latitude, longitude, lineKey, map]);
  return null;
}

export function CycloneMap({
  points,
  fallback,
  name,
}: {
  points: CyclonePoint[];
  fallback?: { latitude: number | null; longitude: number | null };
  name: string;
}) {
  const usable = points.filter((point) => point.latitude != null && point.longitude != null);
  const markers = usable.length
    ? usable
    : fallback?.latitude != null && fallback.longitude != null
      ? [{ latitude: fallback.latitude, longitude: fallback.longitude, label: "Latest position" }]
      : [];
  const center: [number, number] = markers.length
    ? [markers[markers.length - 1].latitude, markers[markers.length - 1].longitude]
    : [15, 80];
  const line = markers.map((point) => [point.latitude, point.longitude] as [number, number]);

  return (
    <MapContainer center={center} zoom={4} className="h-[360px] w-full rounded-2xl" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Recenter center={center} line={line} />
      {line.length > 1 ? <Polyline positions={line} pathOptions={{ color: "#ef6b6b", weight: 3 }} /> : null}
      {markers.map((point, index) => (
        <Marker key={`${point.latitude}-${point.longitude}-${index}`} position={[point.latitude, point.longitude]} icon={icon}>
          <Popup>
            {name}
            {point.label ? ` · ${point.label}` : ""}
            {point.timestamp ? ` · ${point.timestamp}` : ""}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
