"use client";

import { createContext, useContext } from "react";
import type { Location } from "@/lib/api";

type LocationState = {
  locationId: string;
  setLocationId: (id: string) => void;
  location?: Location;
  locations: Location[];
};

export const LocationContext = createContext<LocationState>({
  locationId: "chennai",
  setLocationId: () => undefined,
  locations: [],
});

export function useLocationState() {
  return useContext(LocationContext);
}
