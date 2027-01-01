import { calculatePanchanga, calculatePositions, findConjunctions, matchRules } from "@/lib/server/astro";
import { latestValidationNote } from "@/lib/server/briefing";
import { fetchForecast, type Location } from "@/lib/server/weather";

function hourStamp(date: Date) {
  return date.toISOString().replace(".000Z", "Z");
}

function localStamp(time: string, timeZone: string) {
  if (!time) return time;
  if (!time.endsWith("Z") && !/[+-]\d\d:\d\d$/.test(time)) return time.slice(0, 16);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(time));
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "00";
  const hour = value("hour") === "24" ? "00" : value("hour");
  return `${value("year")}-${value("month")}-${value("day")}T${hour}:${value("minute")}`;
}

export async function buildTimeline(location: Location, selectedUtc: string, hours = 48) {
  const selected = new Date(selectedUtc);
  if (Number.isNaN(selected.getTime())) throw new Error("Invalid datetime");
  const weather = await fetchForecast(location);
  const start = new Date(selected);
  start.setUTCMinutes(0, 0, 0);
  const samples = [];
  const events = [];
  let previousTithi: string | null = null;
  let previousNakshatra: string | null = null;
  for (let offset = 0; offset < hours; offset += 1) {
    const stamp = hourStamp(new Date(start.getTime() + offset * 3600000));
    const panchanga = calculatePanchanga(stamp, location.latitude, location.longitude);
    samples.push({
      timestamp_utc: stamp,
      tithi: panchanga.tithi.name,
      paksha: panchanga.tithi.paksha,
      nakshatra: panchanga.nakshatra.name,
      pada: panchanga.nakshatra.pada,
      yoga: panchanga.yoga.name,
      lunar_phase: panchanga.lunar_phase.phase_name,
    });
    if (previousTithi && panchanga.tithi.name !== previousTithi) {
      events.push({ timestamp_utc: stamp, kind: "tithi", label: `${previousTithi} → ${panchanga.tithi.name}` });
    }
    if (previousNakshatra && panchanga.nakshatra.name !== previousNakshatra) {
      events.push({ timestamp_utc: stamp, kind: "nakshatra", label: `${previousNakshatra} → ${panchanga.nakshatra.name}` });
    }
    previousTithi = panchanga.tithi.name;
    previousNakshatra = panchanga.nakshatra.name;
  }
  const selectedStamp = hourStamp(selected);
  const panchanga = calculatePanchanga(selectedStamp, location.latitude, location.longitude);
  const positions = calculatePositions(selectedStamp);
  const hourly = (weather.hourly || {}) as Record<string, Array<string | number | null> | undefined>;
  const hourlyTimes = ((hourly.time || []) as string[]).map((time) => localStamp(String(time), location.timezone));
  const selectedLocalHour = new Intl.DateTimeFormat("en-CA", {
    timeZone: location.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(selected).reduce((stamp, part) => ({ ...stamp, [part.type]: part.value }), {} as Record<string, string>);
  const selectedKey = `${selectedLocalHour.year}-${selectedLocalHour.month}-${selectedLocalHour.day}T${selectedLocalHour.hour}`;
  const startIndex = Math.max(0, hourlyTimes.findIndex((time) => String(time).slice(0, 13) >= selectedKey));
  const weatherTrack = hourlyTimes.slice(startIndex, startIndex + hours).map((time, offset) => {
    const index = startIndex + offset;
    return {
    time,
    temperature_2m: hourly.temperature_2m?.[index] ?? null,
    precipitation: hourly.precipitation?.[index] ?? null,
    precipitation_probability: hourly.precipitation_probability?.[index] ?? null,
    wind_speed_10m: hourly.wind_speed_10m?.[index] ?? null,
    wind_gusts_10m: hourly.wind_gusts_10m?.[index] ?? null,
    pressure_msl: hourly.pressure_msl?.[index] ?? null,
    cloud_cover: hourly.cloud_cover?.[index] ?? null,
    };
  });
  const validation = latestValidationNote();
  return {
    location,
    selected_utc: selectedStamp,
    weather: {
      current: weather.current
        ? { ...weather.current, time: localStamp(String(weather.current.time || ""), location.timezone) }
        : weather.current,
      hourly: weatherTrack,
      daily: weather.daily,
      source: weather.source,
    },
    astro: {
      panchanga,
      samples,
      events,
      conjunctions: findConjunctions(positions),
      rule_matches: matchRules(panchanga, positions, location.country, selectedStamp),
      calculation: {
        engine: positions.engine,
        ayanamsha: panchanga.ayanamsha,
        ayanamsha_degrees: panchanga.ayanamsha_degrees,
        convention: "Sidereal Lahiri unless settings change the ayanamsha. Astro values are calculated context, not a forecast.",
      },
    },
    evidence: {
      status: validation.astro_added_value ? "experimental_holdout_only" : "no_validated_added_signal",
      label: validation.astro_added_value ? "EXPERIMENTAL / NOT VALIDATED" : "No validated added signal",
      note: validation.note,
    },
    disclaimer: "Weather values are operational meteorology. Astro events show temporal overlap only and are not causes of weather.",
  };
}

export async function radarFrames() {
  const response = await fetch("https://api.rainviewer.com/public/weather-maps.json", { cache: "no-store" });
  if (!response.ok) throw new Error(`RainViewer returned ${response.status}`);
  const payload = await response.json();
  const frames = [...(payload.radar?.past || []), ...(payload.radar?.nowcast || [])];
  return {
    host: payload.host || "https://tilecache.rainviewer.com",
    frames: frames.map((frame: { time: number; path: string }) => ({
      time_utc: new Date(frame.time * 1000).toISOString(),
      path: frame.path,
    })),
    source: "RainViewer",
  };
}
