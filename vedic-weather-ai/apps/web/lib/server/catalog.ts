import locations from "@/data/locations.json";
import sources from "@/data/data_sources.json";
import type { Location } from "@/lib/server/weather";

export function listLocations(): Location[] {
  return locations as Location[];
}

export function resolveLocation(locationId?: string | null, latitude?: number | null, longitude?: number | null): Location {
  if (locationId) {
    const match = listLocations().find((item) => item.id === locationId);
    if (!match) throw new Error(`Unknown location: ${locationId}`);
    return match;
  }
  if (latitude == null || longitude == null) return listLocations()[0];
  return {
    id: "custom",
    name: "Custom location",
    country: "Unknown",
    latitude,
    longitude,
    timezone: "UTC",
  };
}

export function dataSources() {
  return sources;
}

const LAYERS: Record<string, string> = {
  true_color: "VIIRS_NOAA20_CorrectedReflectance_TrueColor",
  modis_aqua: "MODIS_Aqua_CorrectedReflectance_TrueColor",
  cloud_fraction: "MODIS_Aqua_Cloud_Fraction_Day",
  infrared: "MODIS_Aqua_Brightness_Temp_Band31_Day",
};

export function satelliteLayers() {
  return [
    { id: "true_color", label: "VIIRS NOAA-20 true color", layer: LAYERS.true_color },
    { id: "modis_aqua", label: "MODIS Aqua true color", layer: LAYERS.modis_aqua },
    { id: "cloud_fraction", label: "MODIS Aqua cloud fraction", layer: LAYERS.cloud_fraction },
    { id: "infrared", label: "MODIS Aqua infrared brightness", layer: LAYERS.infrared },
  ];
}

export async function fetchSatellite(location: Location, layerId: string, day?: string | null) {
  const layer = LAYERS[layerId] || LAYERS.true_color;
  const requested = day ? new Date(`${day}T00:00:00Z`) : new Date(Date.now() - 2 * 86400000);
  const span = 12;
  const bbox = [
    Math.max(-180, location.longitude - span),
    Math.max(-90, location.latitude - span),
    Math.min(180, location.longitude + span),
    Math.min(90, location.latitude + span),
  ].join(",");
  let lastError = "Satellite imagery unavailable";
  for (let offset = 0; offset < 10; offset += 1) {
    const stamp = new Date(requested.getTime() - offset * 86400000).toISOString().slice(0, 10);
    const url = new URL("https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi");
    url.searchParams.set("SERVICE", "WMS");
    url.searchParams.set("REQUEST", "GetMap");
    url.searchParams.set("VERSION", "1.3.0");
    url.searchParams.set("LAYERS", layer);
    url.searchParams.set("CRS", "CRS:84");
    url.searchParams.set("BBOX", bbox);
    url.searchParams.set("WIDTH", "768");
    url.searchParams.set("HEIGHT", "512");
    url.searchParams.set("FORMAT", "image/jpeg");
    url.searchParams.set("TIME", stamp);
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      lastError = `GIBS returned ${response.status}`;
      continue;
    }
    const content = Buffer.from(await response.arrayBuffer());
    if (content.length > 8000) {
      return {
        content,
        meta: {
          provider: "NASA GIBS",
          layer,
          layer_id: layerId,
          requested_date: requested.toISOString().slice(0, 10),
          image_date: stamp,
          bbox,
          retrieved_at_utc: new Date().toISOString(),
          note: "Satellite imagery is an observational product. It is not an official warning.",
        },
      };
    }
    lastError = `empty image for ${stamp}`;
  }
  throw new Error(lastError);
}

type Json = Record<string, unknown>;

function asRecord(value: unknown): Json {
  return value && typeof value === "object" ? (value as Json) : {};
}

function normalizeEvent(feature: Json) {
  const props = asRecord(feature.properties);
  const coords = (asRecord(feature.geometry).coordinates as Array<number | null>) || [null, null];
  const severity = asRecord(props.severitydata);
  return {
    id: String(props.eventid),
    episode_id: props.episodeid,
    name: props.eventname || props.name,
    title: props.name,
    basin_hint: props.country,
    alert_level: props.alertlevel,
    is_current: String(props.iscurrent || "").toLowerCase() === "true",
    source_agency: props.source,
    from_date: props.fromdate,
    to_date: props.todate,
    latitude: coords[1],
    longitude: coords[0],
    max_wind_kmh: severity.severity,
    severity_text: severity.severitytext,
    report_url: asRecord(props.url).report,
  };
}

export async function searchCyclones(days = 180) {
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  const url = new URL("https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH");
  url.searchParams.set("eventlist", "TC");
  url.searchParams.set("fromdate", start.toISOString().slice(0, 10));
  url.searchParams.set("todate", end.toISOString().slice(0, 10));
  url.searchParams.set("alertlevel", "green;orange;red");
  const errors: string[] = [];
  let events: ReturnType<typeof normalizeEvent>[] = [];
  try {
    const response = await fetch(url, { cache: "no-store" });
    const payload = asRecord(await response.json());
    events = ((payload.features as Array<Json>) || []).map(normalizeEvent);
  } catch (error) {
    errors.push(String(error));
  }
  let nhc: unknown[] = [];
  try {
    const response = await fetch("https://www.nhc.noaa.gov/CurrentStorms.json", { cache: "no-store" });
    nhc = (asRecord(await response.json()).activeStorms as unknown[]) || [];
  } catch (error) {
    errors.push(String(error));
  }
  return {
    active: events.filter((item) => item.is_current),
    events,
    nhc_active: nhc,
    errors,
    source: { provider: "GDACS / JTWC / NOAA NHC", dataset: "tropical-cyclone-events", retrieved_at_utc: new Date().toISOString() },
    disclaimer: "Cyclone tracks and emergency guidance must follow official meteorological agencies.",
  };
}

export async function cycloneTrack(eventId: string, episodeId?: string | number | null) {
  const url = new URL("https://www.gdacs.org/gdacsapi/api/polygons/getgeometry");
  url.searchParams.set("eventtype", "TC");
  url.searchParams.set("eventid", eventId);
  if (episodeId != null) url.searchParams.set("episodeid", String(episodeId));
  try {
    const response = await fetch(url, { cache: "no-store" });
    const payload = asRecord(await response.json());
    const points = ((payload.features as Array<Json>) || [])
      .filter((feature) => asRecord(feature.geometry).type === "Point")
      .map((feature) => {
        const geometry = asRecord(feature.geometry);
        const props = asRecord(feature.properties);
        const coords = (geometry.coordinates as number[]) || [];
        return {
          timestamp: props.polygondate || props.todate,
          longitude: coords[0],
          latitude: coords[1],
          label: props.polygonlabel,
        };
      });
    return { event_id: eventId, points, note: "Track points come from GDACS geometry. This platform does not issue an independent forecast track." };
  } catch (error) {
    return { event_id: eventId, points: [], error: String(error), note: "Track points come from GDACS geometry." };
  }
}
