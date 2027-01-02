const USER_AGENT = "VedicWeatherAI/0.2 (published research dashboard)";

export type Location = {
  id: string;
  name: string;
  country: string;
  region?: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
};

function source(provider: string, dataset: string, extra: Record<string, unknown> = {}) {
  return {
    provider,
    dataset,
    retrieved_at_utc: new Date().toISOString(),
    license_note: "Use subject to the provider's published terms.",
    ...extra,
  };
}

type Json = Record<string, unknown>;

function asRecord(value: unknown): Json {
  return value && typeof value === "object" ? (value as Json) : {};
}

async function getJson(url: string, params?: Record<string, string>) {
  const target = new URL(url);
  if (params) Object.entries(params).forEach(([key, value]) => target.searchParams.set(key, value));
  const response = await fetch(target, { headers: { "User-Agent": USER_AGENT }, cache: "no-store" });
  if (!response.ok) throw new Error(`${target.host} returned ${response.status}`);
  return response.json();
}

function localDay(stamp: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(stamp));
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "01";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function metnoForecast(latitude: number, longitude: number, timezone: string, data: Json) {
  const properties = asRecord(data.properties);
  const series = (properties.timeseries as Array<Json>) || [];
  const firstPoint = asRecord(series[0]);
  const firstData = asRecord(firstPoint.data);
  const first = asRecord(asRecord(firstData.instant).details);
  const precip = Number(asRecord(asRecord(firstData.next_1_hours).details).precipitation_amount ?? 0);
  const hourly: Record<string, Array<string | number | null>> = {
    time: [], temperature_2m: [], precipitation: [], wind_speed_10m: [], relative_humidity_2m: [], pressure_msl: [], cloud_cover: [],
  };
  const dailyMap: Record<string, { temp: number[]; precip: number[]; humidity: number[]; pressure: number[]; wind: number[]; cloud: number[] }> = {};
  for (const point of series) {
    const pointData = asRecord(point.data);
    const details = asRecord(asRecord(pointData.instant).details);
    const nextHour = asRecord(asRecord(pointData.next_1_hours).details);
    const stamp = String(point.time || "");
    hourly.time.push(stamp);
    hourly.temperature_2m.push((details.air_temperature as number | null) ?? null);
    hourly.relative_humidity_2m.push((details.relative_humidity as number | null) ?? null);
    hourly.precipitation.push((nextHour.precipitation_amount as number | null) ?? null);
    hourly.pressure_msl.push((details.air_pressure_at_sea_level as number | null) ?? null);
    hourly.cloud_cover.push((details.cloud_area_fraction as number | null) ?? null);
    const wind = details.wind_speed == null ? null : Math.round(Number(details.wind_speed) * 36) / 10;
    hourly.wind_speed_10m.push(wind);
    const day = localDay(stamp, timezone);
    const bucket = dailyMap[day] || { temp: [], precip: [], humidity: [], pressure: [], wind: [], cloud: [] };
    if (details.air_temperature != null) bucket.temp.push(Number(details.air_temperature));
    if (nextHour.precipitation_amount != null) bucket.precip.push(Number(nextHour.precipitation_amount));
    if (details.relative_humidity != null) bucket.humidity.push(Number(details.relative_humidity));
    if (details.air_pressure_at_sea_level != null) bucket.pressure.push(Number(details.air_pressure_at_sea_level));
    if (wind != null) bucket.wind.push(wind);
    if (details.cloud_area_fraction != null) bucket.cloud.push(Number(details.cloud_area_fraction));
    dailyMap[day] = bucket;
  }
  const days = Object.keys(dailyMap).sort().slice(0, 10);
  return {
    location: { latitude, longitude, timezone },
    current: {
      time: firstPoint.time,
      temperature_2m: first.air_temperature,
      relative_humidity_2m: first.relative_humidity,
      precipitation: precip,
      rain: precip,
      pressure_msl: first.air_pressure_at_sea_level,
      cloud_cover: first.cloud_area_fraction,
      wind_speed_10m: first.wind_speed == null ? null : Math.round(Number(first.wind_speed) * 36) / 10,
      wind_direction_10m: first.wind_from_direction,
      weather_code: asRecord(asRecord(firstData.next_1_hours).summary).symbol_code,
    },
    hourly,
    daily: {
      time: days,
      temperature_2m_max: days.map((day) => (dailyMap[day].temp.length ? Math.max(...dailyMap[day].temp) : null)),
      temperature_2m_min: days.map((day) => (dailyMap[day].temp.length ? Math.min(...dailyMap[day].temp) : null)),
      temperature_2m_mean: days.map((day) => (dailyMap[day].temp.length ? dailyMap[day].temp.reduce((a, b) => a + b, 0) / dailyMap[day].temp.length : null)),
      precipitation_sum: days.map((day) => dailyMap[day].precip.reduce((a, b) => a + b, 0)),
      relative_humidity_2m_mean: days.map((day) => (dailyMap[day].humidity.length ? dailyMap[day].humidity.reduce((a, b) => a + b, 0) / dailyMap[day].humidity.length : null)),
      pressure_msl_mean: days.map((day) => (dailyMap[day].pressure.length ? dailyMap[day].pressure.reduce((a, b) => a + b, 0) / dailyMap[day].pressure.length : null)),
      wind_speed_10m_max: days.map((day) => (dailyMap[day].wind.length ? Math.max(...dailyMap[day].wind) : null)),
      cloud_cover_mean: days.map((day) => (dailyMap[day].cloud.length ? Math.round(dailyMap[day].cloud.reduce((a, b) => a + b, 0) / dailyMap[day].cloud.length) : null)),
    },
    source: source("MET Norway", "locationforecast-2.0", { updated_at: asRecord(asRecord(data.properties).meta).updated_at }),
    disclaimer: "Operational forecast values come from meteorological models, not astrological rules.",
  };
}

const forecastCache = new Map<string, { expires: number; payload: {
  current: unknown;
  hourly: unknown;
  daily: unknown;
  source: ReturnType<typeof source>;
  disclaimer: string;
} }>();

function forecastCacheKey(location: Location, pastDays: number) {
  return `${location.latitude},${location.longitude},${location.timezone},${pastDays}`;
}

export async function fetchForecast(location: Location, pastDays = 0) {
  try {
    const data = await getJson("https://api.open-meteo.com/v1/forecast", {
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,pressure_msl,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,weather_code",
      hourly: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,precipitation_probability,pressure_msl,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility",
      daily: "temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,precipitation_probability_max,relative_humidity_2m_mean,pressure_msl_mean,wind_speed_10m_max,wind_gusts_10m_max,cloud_cover_mean",
      forecast_days: "10",
      past_days: String(pastDays),
      timezone: location.timezone,
    });
    const payload = {
      current: data.current,
      hourly: data.hourly,
      daily: data.daily,
      source: source("Open-Meteo", "forecast"),
      disclaimer: "Operational forecast values come from meteorological models, not astrological rules.",
    };
    forecastCache.set(forecastCacheKey(location, pastDays), { expires: Date.now() + 30 * 60 * 1000, payload });
    return payload;
  } catch {
    const cached = forecastCache.get(forecastCacheKey(location, pastDays));
    if (cached && cached.expires > Date.now()) return cached.payload;
    try {
      const data = await getJson("https://api.open-meteo.com/v1/forecast", {
        latitude: String(location.latitude),
        longitude: String(location.longitude),
        current: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,pressure_msl,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,weather_code",
        hourly: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,precipitation_probability,pressure_msl,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility",
        daily: "temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,precipitation_probability_max,relative_humidity_2m_mean,pressure_msl_mean,wind_speed_10m_max,wind_gusts_10m_max,cloud_cover_mean",
        forecast_days: "10",
        past_days: String(pastDays),
        timezone: location.timezone,
      });
      const payload = {
        current: data.current,
        hourly: data.hourly,
        daily: data.daily,
        source: source("Open-Meteo", "forecast"),
        disclaimer: "Operational forecast values come from meteorological models, not astrological rules.",
      };
      forecastCache.set(forecastCacheKey(location, pastDays), { expires: Date.now() + 30 * 60 * 1000, payload });
      return payload;
    } catch {
      // Fall through to the MET Norway backup below.
    }
    const data = await getJson("https://api.met.no/weatherapi/locationforecast/2.0/compact", {
      lat: location.latitude.toFixed(4),
      lon: location.longitude.toFixed(4),
    });
    return metnoForecast(location.latitude, location.longitude, location.timezone, data);
  }
}

function nasaHistory(latitude: number, longitude: number, start: string, end: string, timezone: string, data: Json) {
  const params = asRecord(asRecord(data.properties).parameter);
  const fill = Number(asRecord(data.header).fill_value ?? -999);
  const precip = asRecord(params.PRECTOTCORR);
  const days = Object.keys(precip).sort();
  const clean = (series: unknown, key: string, scale = 1) => {
    const value = asRecord(series)[key];
    if (value == null || Number(value) === fill) return null;
    return Math.round(Number(value) * scale * 1000) / 1000;
  };
  return {
    location: { latitude, longitude, timezone },
    start_date: start,
    end_date: end,
    daily: {
      time: days.map((day) => `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`),
      precipitation_sum: days.map((day) => clean(params.PRECTOTCORR, day)),
      temperature_2m_mean: days.map((day) => clean(params.T2M, day)),
      temperature_2m_max: days.map((day) => clean(params.T2M_MAX, day)),
      temperature_2m_min: days.map((day) => clean(params.T2M_MIN, day)),
      relative_humidity_2m_mean: days.map((day) => clean(params.RH2M, day)),
      pressure_msl_mean: days.map((day) => clean(params.PS, day, 10)),
      wind_speed_10m_max: days.map((day) => clean(params.WS10M, day, 3.6)),
      cloud_cover_mean: days.map(() => null),
    },
    source: source("NASA POWER", "daily-point"),
  };
}

export async function fetchHistorical(location: Location, start: string, end: string) {
  try {
    const data = await getJson("https://archive-api.open-meteo.com/v1/archive", {
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      start_date: start,
      end_date: end,
      daily: "temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,relative_humidity_2m_mean,pressure_msl_mean,wind_speed_10m_max,cloud_cover_mean",
      timezone: location.timezone,
    });
    return {
      start_date: start,
      end_date: end,
      daily: data.daily,
      source: source("Open-Meteo", "historical-archive"),
    };
  } catch {
    const data = await getJson("https://power.larc.nasa.gov/api/temporal/daily/point", {
      parameters: "PRECTOTCORR,T2M,T2M_MAX,T2M_MIN,RH2M,PS,WS10M,WD10M",
      community: "AG",
      longitude: String(location.longitude),
      latitude: String(location.latitude),
      start: start.replaceAll("-", ""),
      end: end.replaceAll("-", ""),
      format: "JSON",
    });
    return nasaHistory(location.latitude, location.longitude, start, end, location.timezone, data);
  }
}

export function defaultHistoricalWindow(days = 365) {
  const end = new Date(Date.now() - 6 * 86400000);
  const start = new Date(end.getTime() - days * 86400000);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

export async function fetchAlerts(location: Location) {
  const official_links = [
    { name: "IMD", url: "https://mausam.imd.gov.in/" },
    { name: "SACHET", url: "https://sachet.ndma.gov.in/" },
    { name: "WMO Severe Weather", url: "https://severeweather.wmo.int/" },
  ];
  if (["united states", "usa", "us"].includes(location.country.toLowerCase())) {
    try {
      const response = await fetch(`https://api.weather.gov/alerts/active?point=${location.latitude},${location.longitude}`, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/geo+json" },
        cache: "no-store",
      });
      const data = asRecord(await response.json());
      const features = (data.features as Array<Json>) || [];
      return {
        alerts: features.map((feature) => {
          const props = asRecord(feature.properties);
          return {
            source: "NOAA / NWS",
            event: props.event,
            severity: props.severity,
            headline: props.headline,
            issue_time: props.sent,
            expiry: props.expires,
            area: props.areaDesc,
          };
        }),
        source: source("NOAA National Weather Service", "alerts-active"),
        official_links,
        disclaimer: "Emergency information is taken only from authorized meteorological agencies.",
      };
    } catch (error) {
      return {
        alerts: [],
        official_links,
        error: String(error),
        disclaimer: "Official alert feed was unavailable. Consult the national meteorological agency.",
      };
    }
  }
  return {
    alerts: [],
    source: null,
    official_links,
    missing_feed: true,
    disclaimer: "This platform does not issue emergency warnings. For India, follow IMD and SACHET. Elsewhere, follow the national meteorological agency.",
  };
}

export function summarize(values: Array<number | null>) {
  const clean = values.filter((value): value is number => value != null);
  if (!clean.length) return { count: 0, min: null, max: null, mean: null, total: null };
  const total = clean.reduce((sum, value) => sum + value, 0);
  return {
    count: clean.length,
    min: Math.round(Math.min(...clean) * 1000) / 1000,
    max: Math.round(Math.max(...clean) * 1000) / 1000,
    mean: Math.round((total / clean.length) * 1000) / 1000,
    total: Math.round(total * 1000) / 1000,
  };
}
