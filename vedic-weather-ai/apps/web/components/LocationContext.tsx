"use client";

import { createContext, useContext } from "react";
import type { Location } from "@/lib/api";
import type { Units } from "@/lib/units";

export type LocationState = {
  locationId: string;
  setLocationId: (id: string) => void;
  location?: Location;
  locations: Location[];
  selectedUtc: string;
  setSelectedUtc: (value: string) => void;
  units: Units;
  setUnits: (units: Units) => void;
  freshness?: string;
  setFreshness: (value: string) => void;
};

export const LocationContext = createContext<LocationState>({
  locationId: "chennai",
  setLocationId: () => undefined,
  locations: [],
  selectedUtc: new Date().toISOString(),
  setSelectedUtc: () => undefined,
  units: "metric",
  setUnits: () => undefined,
  setFreshness: () => undefined,
});

export function useLocationState() {
  return useContext(LocationContext);
}
