import { NextRequest, NextResponse } from "next/server";
import { analyze, generateReport } from "@/lib/server/assistant";
import {
  calculatePanchanga,
  calculatePositions,
  calculateTransits,
  findConjunctions,
  matchRules,
  traditionalAspects,
} from "@/lib/server/astro";
import { buildBriefing } from "@/lib/server/briefing";
import {
  cycloneTrack,
  dataSources,
  fetchSatellite,
  listLocations,
  resolveLocation,
  satelliteLayers,
  searchCyclones,
} from "@/lib/server/catalog";
import { runExperiment } from "@/lib/server/research";
import { buildTimeline, radarFrames } from "@/lib/server/timeline";
import {
  authenticate,
  getSettings,
  listExperiments,
  listPredictions,
  listReports,
  registerUser,
  saveExperiment,
  savePrediction,
  setSettings,
} from "@/lib/server/store";
import {
  defaultHistoricalWindow,
  fetchAlerts,
  fetchForecast,
  fetchHistorical,
  summarize,
} from "@/lib/server/weather";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ path: string[] }> };

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

function fail(message: string, status = 400) {
  return new NextResponse(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
}

function queryLocation(url: URL) {
  const locationId = url.searchParams.get("location_id");
  const latitude = url.searchParams.get("latitude");
  const longitude = url.searchParams.get("longitude");
  return resolveLocation(
    locationId,
    latitude == null ? null : Number(latitude),
    longitude == null ? null : Number(longitude),
  );
}

async function readBody(request: NextRequest) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function daysBetween(start: string, end: string) {
  return Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1;
}

async function handle(request: NextRequest, path: string[]) {
  const url = request.nextUrl;
  const route = path.join("/");

  if (route === "health" || route === "v1/health") {
    return json({ status: "ok", service: "Vedic Weather AI", engine: "Astronomy Engine", time_utc: new Date().toISOString() });
  }

  if (request.method === "GET" && route === "v1/locations") {
    return json({ locations: listLocations(), source: "platform registry" });
  }

  if (request.method === "GET" && route === "v1/settings") {
    const current = getSettings();
    return json({ ...current, sources: dataSources() });
  }

  if (request.method === "POST" && route === "v1/settings") {
    const body = await readBody(request);
    const current = setSettings({ ayanamsha: body.ayanamsha, default_location: body.default_location });
    return json({ ...current, sources: dataSources() });
  }

  if (request.method === "GET" && route === "v1/sources") {
    return json({ sources: dataSources() });
  }

  if (request.method === "GET" && (route === "v1/weather/forecast" || route === "v1/weather/hourly" || route === "v1/weather/daily" || route === "v1/weather/current")) {
    const location = queryLocation(url);
    const data = await fetchForecast(location);
    return json({ ...data, location });
  }

  if (request.method === "GET" && (route === "v1/weather/rainfall" || route === "v1/weather/historical")) {
    const location = queryLocation(url);
    const window = defaultHistoricalWindow(365);
    const start = url.searchParams.get("start_date") || window.start;
    const end = url.searchParams.get("end_date") || window.end;
    if (daysBetween(start, end) > 800) return fail("Historical window is too large", 400);
    const data = await fetchHistorical(location, start, end);
    return json({ ...data, location });
  }

  if (request.method === "GET" && route === "v1/weather/alerts") {
    const location = queryLocation(url);
    return json({ location, ...(await fetchAlerts(location)) });
  }

  if (request.method === "GET" && ["v1/weather/temperature", "v1/weather/wind", "v1/weather/pressure"].includes(route)) {
    const location = queryLocation(url);
    const variable = route.split("/").pop() as string;
    const window = defaultHistoricalWindow(90);
    const start = url.searchParams.get("start_date") || window.start;
    const end = url.searchParams.get("end_date") || window.end;
    const history = await fetchHistorical(location, start, end);
    const mapping: Record<string, string> = {
      temperature: "temperature_2m_mean",
      wind: "wind_speed_10m_max",
      pressure: "pressure_msl_mean",
    };
    const key = mapping[variable];
    const series = (history.daily as Record<string, Array<number | null | string>>)[key] || [];
    const times = history.daily.time || [];
    return json({
      location,
      variable,
      field: key,
      start_date: start,
      end_date: end,
      summary: summarize(series as Array<number | null>),
      series: times.map((day: string, index: number) => ({ date: day, value: series[index] ?? null })),
      source: history.source,
    });
  }

  if (request.method === "GET" && route === "v1/overview") {
    const location = queryLocation(url);
    const briefing = await buildBriefing(
      location.id === "custom" ? null : location.id,
      location.latitude,
      location.longitude,
      url.searchParams.get("datetime"),
    );
    const cyclones = await searchCyclones(60);
    return json({
      generated_at_utc: briefing.issued_at_utc,
      location,
      weather: briefing.weather,
      panchanga: briefing.panchanga,
      positions: briefing.positions,
      rule_matches: briefing.rule_matches,
      alerts: briefing.alerts,
      cyclones,
      briefing,
      engine: { name: "Astronomy Engine", version: "2.1.19" },
      principles: [
        "Astronomy calculations are deterministic and reproducible.",
        "Astro-derived signals are evaluated independently of meteorological models.",
        "No astrological hypothesis is presented as a proven weather mechanism.",
        "Emergency alerts rely on authoritative meteorological sources.",
      ],
    });
  }

  if (request.method === "GET" && route === "v1/timeline") {
    const location = queryLocation(url);
    const selected = url.searchParams.get("datetime") || new Date().toISOString();
    const hours = Math.min(Number(url.searchParams.get("hours") || 48), 72);
    return json(await buildTimeline(location, selected, hours));
  }

  if (request.method === "GET" && route === "v1/map/radar") {
    return json(await radarFrames());
  }

  if (request.method === "GET" && route === "v1/briefing") {
    const location = queryLocation(url);
    return json(
      await buildBriefing(
        location.id === "custom" ? null : location.id,
        location.latitude,
        location.longitude,
        url.searchParams.get("datetime"),
      ),
    );
  }

  if (request.method === "POST" && route === "v1/astro/calculate") {
    const body = await readBody(request);
    const datetime = body.datetime || new Date().toISOString();
    const ayanamsha = body.ayanamsha || "lahiri";
    const positions = calculatePositions(datetime, ayanamsha);
    const panchanga = calculatePanchanga(datetime, body.latitude, body.longitude, ayanamsha);
    return json({
      positions,
      panchanga,
      conjunctions: findConjunctions(positions, body.conjunction_orb_deg || 8),
      traditional_aspects: traditionalAspects(positions),
      rule_matches: matchRules(panchanga, positions, null, datetime),
      engine: { name: "Astronomy Engine", version: "2.1.19" },
    });
  }

  if (request.method === "GET" && route === "v1/astro/transits") {
    const datetime = url.searchParams.get("datetime") || new Date().toISOString();
    const days = Math.min(Number(url.searchParams.get("days") || 14), 60);
    const graha = url.searchParams.get("graha") || "Moon";
    const ayanamsha = url.searchParams.get("ayanamsha") || "lahiri";
    return json(calculateTransits(datetime, days, graha, ayanamsha));
  }

  if (request.method === "GET" && route === "v1/astro/panchanga") {
    const datetime = url.searchParams.get("datetime") || new Date().toISOString();
    return json(calculatePanchanga(datetime, Number(url.searchParams.get("latitude")), Number(url.searchParams.get("longitude")), url.searchParams.get("ayanamsha") || "lahiri"));
  }

  if (request.method === "GET" && (route === "v1/cyclones/history" || route === "v1/cyclones/active")) {
    const days = Math.min(Number(url.searchParams.get("days") || (route.endsWith("active") ? 90 : 180)), 400);
    return json(await searchCyclones(days));
  }

  if (request.method === "GET" && path[0] === "v1" && path[1] === "cyclones" && path[3] === "track") {
    const catalog = await searchCyclones(400);
    const event = catalog.events.find((item) => item.id === path[2]);
    const episodeId = event?.episode_id;
    return json(await cycloneTrack(path[2], typeof episodeId === "string" || typeof episodeId === "number" ? episodeId : null));
  }

  if (request.method === "GET" && route === "v1/satellite/layers") {
    return json({ layers: satelliteLayers(), provider: "NASA GIBS" });
  }

  if (request.method === "GET" && (route === "v1/satellite/meta" || route === "v1/satellite/image")) {
    const location = queryLocation(url);
    const layer = url.searchParams.get("layer") || "true_color";
    const date = url.searchParams.get("date");
    const image = await fetchSatellite(location, layer, date);
    if (route === "v1/satellite/meta") return json({ location, ...image.meta });
    return new NextResponse(image.content, {
      headers: {
        "content-type": "image/jpeg",
        "X-Image-Date": image.meta.image_date,
        "X-Image-Layer": image.meta.layer,
        "X-Image-Provider": image.meta.provider,
      },
    });
  }

  if (request.method === "POST" && (route === "v1/research/experiments/run" || route === "v1/research/experiments")) {
    const body = await readBody(request);
    const location = resolveLocation(body.location_id, body.latitude, body.longitude);
    const start = body.start_date || "2022-01-01";
    const end = body.end_date || "2024-12-31";
    if (daysBetween(start, end) > 1200) return fail("Research window cannot exceed 1200 days", 400);
    const result = await runExperiment(location, start, end, Number(body.rain_threshold_mm || 2.5));
    const record = { experiment_id: result.experiment_id, created_at: new Date().toISOString(), result };
    saveExperiment(record);
    return json(result);
  }

  if (request.method === "GET" && route === "v1/research/validation") {
    return json({
      experiments: listExperiments().map((item) => {
        const result = (item.result || {}) as {
          critical_comparison?: unknown;
          classification?: unknown;
          conclusion?: unknown;
        };
        return {
          experiment_id: item.experiment_id,
          created_at: item.created_at,
          comparison: result.critical_comparison,
          classification: result.classification,
          conclusion: result.conclusion,
        };
      }),
    });
  }

  if (request.method === "GET" && route === "v1/research/hypotheses") {
    return json({ disclaimer: "These records are research hypotheses. They are not operational forecast rules." });
  }

  if (request.method === "POST" && route === "v1/predictions/run") {
    const location = queryLocation(url);
    const body = await readBody(request);
    const requested = url.searchParams.get("datetime") || body.datetime || new Date().toISOString();
    const parsed = new Date(String(requested));
    const issuedDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    const now = issuedDate.toISOString().replace(".000Z", "Z");
    const weather = await fetchForecast(location);
    const panchanga = calculatePanchanga(now, location.latitude, location.longitude);
    const positions = calculatePositions(now);
    const daily = weather.daily || {};
    const expected = daily.precipitation_sum?.[0] ?? null;
    const rainProb = expected == null ? null : Math.min(0.95, Math.max(0, Number(expected) / 20));
    const matches = matchRules(panchanga, positions, location.country, now);
    const provider = weather.source?.provider || "unknown";
    const weatherSummary =
      `Operational rainfall outlook for ${location.name} from ${provider}: ` +
      `${expected ?? "unavailable"} mm for ${daily.time?.[0] ?? "the current forecast day"}. ` +
      "The display probability is derived from that precipitation forecast and is not a calibrated probability.";
    const astroSummary =
      `Calculated Vedic context at ${now}: ${panchanga.vara.name}, ${panchanga.tithi.paksha} ${panchanga.tithi.name}, ` +
      `${panchanga.nakshatra.name} pada ${panchanga.nakshatra.pada}, yoga ${panchanga.yoga.name}, ` +
      `lunar phase ${String(panchanga.lunar_phase.phase_name).replaceAll("_", " ")}. ` +
      "This is research context, not a rainfall forecast.";
    const payload = {
      prediction_id: `pred_${location.id}_${now}`,
      location,
      issued_at_utc: now,
      valid_from: daily.time?.[0] ?? null,
      valid_to: daily.time?.[1] ?? null,
      weather_model: {
        source: weather.source,
        expected_rainfall_mm: expected,
        rainfall_probability_proxy: rainProb,
        note: "Probability proxy is derived from the meteorological precipitation forecast for display only.",
      },
      experimental_astro_model: {
        validated: false,
        panchanga,
        rule_matches: matches,
        note: "Astro output is an experimental research layer and is not a forecast.",
      },
      official_alert: await fetchAlerts(location),
      combined_briefing: {
        issued_at_utc: now,
        combined: {
          summary: `${weatherSummary} ${astroSummary} The operational outlook stays with modern meteorology.`,
        },
        disclaimer:
          "This comparison uses calculated astronomy and an identified meteorological source. It is not an official forecast bulletin or emergency warning.",
      },
      model_version: "0.2.0",
      sources: [provider, "Astronomy Engine", "Vedic rule registry"],
      disclaimer: "Emergency decisions must follow official meteorological warnings.",
    };
    savePrediction(payload);
    return json(payload);
  }

  if (request.method === "GET" && route === "v1/predictions") {
    return json({ predictions: listPredictions() });
  }

  if (request.method === "POST" && (route === "v1/ai/chat" || route === "v1/ai/analyze")) {
    const body = await readBody(request);
    return json(await analyze(String(body.question || ""), body.location_id || "chennai", body.datetime || null));
  }

  if (request.method === "POST" && route === "v1/ai/report") {
    const body = await readBody(request);
    return json(await generateReport(body.report_type || "daily_weather", body.location_id || "chennai", body.datetime || null));
  }

  if (request.method === "GET" && route === "v1/ai/reports") {
    return json({ reports: listReports() });
  }

  if (request.method === "POST" && route === "v1/auth/register") {
    const body = await readBody(request);
    try {
      return json(registerUser(String(body.email || ""), String(body.password || "")));
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Registration failed", 400);
    }
  }

  if (request.method === "POST" && route === "v1/auth/login") {
    const body = await readBody(request);
    try {
      return json(authenticate(String(body.email || ""), String(body.password || "")));
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Authentication failed", 401);
    }
  }

  return fail("The page could not be found", 404);
}

async function dispatch(request: NextRequest, context: Ctx) {
  try {
    const { path } = await context.params;
    return await handle(request, path || []);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed";
    const status = message.startsWith("Unknown location") ? 404 : 503;
    return fail(message, status);
  }
}

export const GET = dispatch;
export const POST = dispatch;
