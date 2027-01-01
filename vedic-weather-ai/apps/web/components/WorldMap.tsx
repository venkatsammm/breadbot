"use client";

import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import type { Location } from "@/lib/api";

const icon = L.divIcon({
  className: "",
  html: `<div style="width:12px;height:12px;border-radius:999px;background:#3ec7c2;border:2px solid #e7eef7;"></div>`,
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

function Recenter({ location }: { location?: Location }) {
  const map = useMap();
  useEffect(() => {
    if (location) map.setView([location.latitude, location.longitude], 4);
  }, [location, map]);
  return null;
}

export function WorldMap({
  locations,
  selected,
  onSelect,
}: {
  locations: Location[];
  selected?: Location;
  onSelect: (id: string) => void;
}) {
  return (
    <MapContainer center={[20, 78]} zoom={3} className="h-[360px] w-full rounded-2xl" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Recenter location={selected} />
      {locations.map((location) => (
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
      ))}
    </MapContainer>
  );
}
