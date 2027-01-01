import { calculatePanchanga, calculatePositions, matchRules } from "@/lib/server/astro";
import { resolveLocation } from "@/lib/server/catalog";
import { listExperiments } from "@/lib/server/store";
import { fetchAlerts, fetchForecast, type Location } from "@/lib/server/weather";

function fmt(value: unknown, suffix = "") {
  if (value == null) return "unavailable";
  return `${value}${suffix}`;
}

export function latestValidationNote() {
  const latest = listExperiments()[0] as
    | { experiment_id?: string; result?: { critical_comparison?: { astro_added_value?: boolean; brier_improvement_of_D_over_B?: number } } }
    | undefined;
  if (!latest) {
    return {
      experiment_id: null,
      astro_added_value: null,
      note: "No holdout experiment is stored yet. The issued rainfall outlook stays with the meteorological forecast.",
    };
  }
  const comparison = latest.result?.critical_comparison || {};
  const added = comparison.astro_added_value;
  return {
    experiment_id: latest.experiment_id || null,
    astro_added_value: added ?? null,
    brier_improvement_of_D_over_B: comparison.brier_improvement_of_D_over_B,
    note: added
      ? "The latest holdout recorded a Brier-score improvement for the combined model. That result is experimental and does not replace the meteorological forecast."
      : "The latest holdout did not show that astro variables beat the weather-only model. The issued rainfall outlook therefore stays with modern meteorology.",
  };
}

function issuedStamp(datetime?: string | null) {
  const parsed = datetime ? new Date(datetime) : new Date();
  const stamp = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return stamp.toISOString().replace(".000Z", "Z");
}

function selectedHour(weather: { hourly?: Record<string, Array<string | number | null> | undefined> }, issued: string) {
  const hourly = weather.hourly || {};
  const times = (hourly.time || []) as string[];
  const index = times.findIndex((time) => String(time).slice(0, 13) === issued.slice(0, 13));
  if (index < 0) return null;
  return {
    time: times[index],
    temperature_2m: hourly.temperature_2m?.[index] ?? null,
    precipitation: hourly.precipitation?.[index] ?? null,
    precipitation_probability: hourly.precipitation_probability?.[index] ?? null,
    wind_speed_10m: hourly.wind_speed_10m?.[index] ?? null,
  };
}

export async function buildBriefing(
  locationId?: string | null,
  latitude?: number | null,
  longitude?: number | null,
  datetime?: string | null,
) {
  const location = resolveLocation(locationId, latitude, longitude);
  return composeForLocation(location, datetime);
}

export async function composeForLocation(location: Location, datetime?: string | null) {
  const issued = issuedStamp(datetime);
  const weather = await fetchForecast(location);
  const panchanga = calculatePanchanga(issued, location.latitude, location.longitude);
  const positions = calculatePositions(issued);
  const matches = matchRules(panchanga, positions, location.country, issued);
  const current = weather.current || {};
  const hour = selectedHour(weather, issued);
  const daily = weather.daily || { time: [], precipitation_sum: [], temperature_2m_max: [], temperature_2m_min: [] };
  const days = (daily.time || []).slice(0, 7).map((day: string, index: number) => ({
    date: day,
    rainfall_mm: daily.precipitation_sum?.[index] ?? null,
    temp_max_c: daily.temperature_2m_max?.[index] ?? null,
    temp_min_c: daily.temperature_2m_min?.[index] ?? null,
  }));
  const todayRain = days[0]?.rainfall_mm ?? null;
  const weekRain = days.length ? Math.round(days.reduce((sum: number, item: { rainfall_mm: number | null }) => sum + Number(item.rainfall_mm || 0), 0) * 10) / 10 : null;
  const provider = weather.source?.provider || "unknown";
  const modernSummary = hour
    ? `Selected hour ${hour.time} from ${provider} for ${location.name}: ` +
      `${fmt(hour.temperature_2m, " °C")}, rain ${fmt(hour.precipitation, " mm")}` +
      `${hour.precipitation_probability == null ? "" : `, probability ${hour.precipitation_probability}%`}` +
      `, wind ${fmt(hour.wind_speed_10m, " km/h")}. ` +
      `Current observation is ${fmt(current.temperature_2m, " °C")}, humidity ${fmt(current.relative_humidity_2m, "%")}, ` +
      `pressure ${fmt(current.pressure_msl, " hPa")}. ` +
      `Today's forecast rainfall is ${fmt(todayRain, " mm")}. ` +
      `The next ${days.length} days total ${fmt(weekRain, " mm")}.`
    : `Modern meteorology for ${location.name} from ${provider}: ` +
      `${fmt(current.temperature_2m, " °C")}, humidity ${fmt(current.relative_humidity_2m, "%")}, ` +
      `pressure ${fmt(current.pressure_msl, " hPa")}, wind ${fmt(current.wind_speed_10m, " km/h")}, ` +
      `precipitation ${fmt(current.precipitation, " mm")}. ` +
      `No hourly forecast is available for ${issued}. ` +
      `Today's forecast rainfall is ${fmt(todayRain, " mm")}. ` +
      `The next ${days.length} days total ${fmt(weekRain, " mm")}.`;
  const astroSummary =
    `Vedic astronomy for ${location.name} at ${issued} using ${panchanga.ayanamsha} ayanamsha: ` +
    `${panchanga.vara.name}, ${panchanga.tithi.paksha} ${panchanga.tithi.name}, ` +
    `${panchanga.nakshatra.name} pada ${panchanga.nakshatra.pada}, ` +
    `yoga ${panchanga.yoga.name}, karana ${panchanga.karana.name}, ` +
    `lunar phase ${String(panchanga.lunar_phase.phase_name).replaceAll("_", " ")}.`;
  const matchText = matches.length
    ? `Research-rule matches: ${matches.map((item) => item.rule_id).join(", ")}. These are untested hypotheses.`
    : "No configured research rule matched this timestamp.";
  const validation = latestValidationNote();
  const combinedSummary =
    `${modernSummary} ${astroSummary} ${matchText} ` +
    "The operational outlook follows modern meteorology. " +
    "Astro values are calculated research context. " +
    validation.note;
  return {
    issued_at_utc: issued,
    location,
    modern: {
      summary: modernSummary,
      current,
      daily: days,
      today_rainfall_mm: todayRain,
      week_rainfall_mm: weekRain,
      source: weather.source,
    },
    astro: {
      summary: astroSummary,
      panchanga,
      grahas: positions.raw_positions.map((item) => ({
        graha: item.graha,
        sidereal_longitude: item.sidereal_longitude,
        sign: item.sign,
        motion: item.motion,
      })),
      rule_matches: matches,
    },
    combined: {
      summary: combinedSummary,
      operational_rainfall_mm: todayRain,
      operational_source: provider,
      astro_used_as: "research_context",
      validation,
    },
    alerts: await fetchAlerts(location),
    weather,
    positions,
    panchanga,
    rule_matches: matches,
    disclaimer:
      "This briefing uses calculated astronomy and identified meteorological sources. It is not an official forecast bulletin or emergency warning.",
  };
}
