import * as Astronomy from "astronomy-engine";
import nakshatras from "@/data/nakshatras.json";
import rules from "@/data/vedic_rules.json";

const SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
const TITHI_NAMES = [
  "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
  "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
  "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima",
  "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
  "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
  "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Amavasya",
];
const YOGA_NAMES = [
  "Vishkumbha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda",
  "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva",
  "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyan",
  "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla",
  "Brahma", "Indra", "Vaidhriti",
];
const KARANA_CYCLE = ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti"];
const VARA_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const BODIES = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"] as const;
const NAKSHATRA_SPAN = 360 / 27;
const TRADITIONAL_ASPECTS: Record<string, number[]> = {
  Sun: [7],
  Moon: [7],
  Mercury: [7],
  Venus: [7],
  Mars: [4, 7, 8],
  Jupiter: [5, 7, 9],
  Saturn: [3, 7, 10],
  Rahu: [5, 7, 9],
  Ketu: [5, 7, 9],
};

export function normalizeDeg(value: number): number {
  return ((value % 360) + 360) % 360;
}

function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

export function ayanamshaDegrees(date: Date, ayanamsha: string): number {
  if (ayanamsha === "tropical") return 0;
  const t = (julianDay(date) - 2451545.0) / 36525;
  const lahiri = 23.857092 + 1.396971 * t + 0.000308 * t * t;
  if (ayanamsha === "raman") return lahiri - 1.446301;
  if (ayanamsha === "krishnamurti") return lahiri - 0.096852;
  return lahiri;
}

function ecliptic(body: Astronomy.Body, date: Date) {
  const time = Astronomy.MakeTime(date);
  const vector = Astronomy.GeoVector(body, time, true);
  const ecl = Astronomy.Ecliptic(vector);
  const equator = Astronomy.Equator(body, time, new Astronomy.Observer(0, 0, 0), true, true);
  return { longitude: ecl.elon, latitude: ecl.elat, declination: equator.dec };
}

function meanNodeLongitude(date: Date): number {
  const t = (julianDay(date) - 2451545.0) / 36525;
  return normalizeDeg(125.04452 - 1934.136261 * t + 0.0020708 * t * t);
}

function motion(speed: number): string {
  if (Math.abs(speed) < 0.02) return "stationary";
  return speed < 0 ? "retrograde" : "direct";
}

export function calculatePositions(datetime: string, ayanamsha = "lahiri") {
  const date = new Date(datetime);
  if (Number.isNaN(date.getTime())) throw new Error("Invalid datetime");
  const next = new Date(date.getTime() + 86400000);
  const ayan = ayanamshaDegrees(date, ayanamsha);
  const raw: Array<{
    graha: string;
    longitude: number;
    tropical_longitude: number;
    sidereal_longitude: number;
    latitude: number;
    speed_deg_per_day: number;
    declination: number | null;
    sign: string;
    motion: string;
  }> = BODIES.map((name) => {
    const now = ecliptic(Astronomy.Body[name], date);
    const later = ecliptic(Astronomy.Body[name], next);
    let speed = later.longitude - now.longitude;
    if (speed > 180) speed -= 360;
    if (speed < -180) speed += 360;
    const sidereal = normalizeDeg(now.longitude - ayan);
    return {
      graha: name,
      longitude: sidereal,
      tropical_longitude: now.longitude,
      sidereal_longitude: sidereal,
      latitude: now.latitude,
      speed_deg_per_day: speed,
      declination: now.declination,
      sign: SIGNS[Math.floor(sidereal / 30)],
      motion: motion(speed),
    };
  });
  const rahuTrop = meanNodeLongitude(date);
  const rahuNext = meanNodeLongitude(next);
  let rahuSpeed = rahuNext - rahuTrop;
  if (rahuSpeed > 180) rahuSpeed -= 360;
  if (rahuSpeed < -180) rahuSpeed += 360;
  const rahuSid = normalizeDeg(rahuTrop - ayan);
  const ketuSid = normalizeDeg(rahuSid + 180);
  raw.push(
    {
      graha: "Rahu",
      longitude: rahuSid,
      tropical_longitude: rahuTrop,
      sidereal_longitude: rahuSid,
      latitude: 0,
      speed_deg_per_day: rahuSpeed,
      declination: null,
      sign: SIGNS[Math.floor(rahuSid / 30)],
      motion: motion(rahuSpeed),
    },
    {
      graha: "Ketu",
      longitude: ketuSid,
      tropical_longitude: normalizeDeg(rahuTrop + 180),
      sidereal_longitude: ketuSid,
      latitude: 0,
      speed_deg_per_day: rahuSpeed,
      declination: null,
      sign: SIGNS[Math.floor(ketuSid / 30)],
      motion: motion(rahuSpeed),
    },
  );
  return {
    timestamp_utc: date.toISOString().replace(".000Z", "Z"),
    ayanamsha,
    ayanamsha_degrees: Number(ayan.toFixed(6)),
    engine: { name: "Astronomy Engine", version: "2.1.19" },
    raw_positions: raw,
  };
}

function nakshatraFromLongitude(longitude: number) {
  const lon = normalizeDeg(longitude);
  const index = Math.floor(lon / NAKSHATRA_SPAN);
  const pada = Math.floor((lon % NAKSHATRA_SPAN) / (NAKSHATRA_SPAN / 4)) + 1;
  return { index: index + 1, name: nakshatras[index], pada, longitude: Number(lon.toFixed(6)) };
}

export function lunarPhase(positions: ReturnType<typeof calculatePositions>) {
  const sun = positions.raw_positions.find((item) => item.graha === "Sun")!;
  const moon = positions.raw_positions.find((item) => item.graha === "Moon")!;
  const angle = normalizeDeg(moon.tropical_longitude - sun.tropical_longitude);
  const names = ["new_moon", "waxing_crescent", "first_quarter", "waxing_gibbous", "full_moon", "waning_gibbous", "last_quarter", "waning_crescent"];
  const phase_name = names[Math.floor(((angle + 22.5) % 360) / 45)];
  return {
    phase_angle_deg: angle,
    phase_name,
    illumination_fraction: Number(((1 - Math.cos((angle * Math.PI) / 180)) / 2).toFixed(4)),
    paksha: angle < 180 ? "shukla" : "krishna",
  };
}

export function calculatePanchanga(datetime: string, latitude?: number | null, longitude?: number | null, ayanamsha = "lahiri") {
  const positions = calculatePositions(datetime, ayanamsha);
  const bodies = Object.fromEntries(positions.raw_positions.map((item) => [item.graha, item]));
  const phase = lunarPhase(positions);
  const tithiIndex = Math.floor(phase.phase_angle_deg / 12);
  const yogaLon = normalizeDeg(bodies.Sun.sidereal_longitude + bodies.Moon.sidereal_longitude);
  const karanaIndex = Math.floor(phase.phase_angle_deg / 6);
  let karana = "Kimstughna";
  if (karanaIndex >= 57) karana = ["Shakuni", "Chatushpada", "Naga"][karanaIndex - 57];
  else if (karanaIndex > 0) karana = KARANA_CYCLE[(karanaIndex - 1) % 7];
  const date = new Date(datetime);
  const varaIndex = date.getUTCDay();
  return {
    timestamp_utc: positions.timestamp_utc,
    ayanamsha,
    ayanamsha_degrees: positions.ayanamsha_degrees,
    tithi: {
      index: tithiIndex + 1,
      name: TITHI_NAMES[tithiIndex],
      paksha: tithiIndex < 15 ? "shukla" : "krishna",
      elapsed_fraction: Number(((phase.phase_angle_deg % 12) / 12).toFixed(4)),
    },
    vara: {
      name: VARA_NAMES[varaIndex],
      method: latitude == null || longitude == null ? "utc_weekday" : "utc_weekday",
    },
    nakshatra: nakshatraFromLongitude(bodies.Moon.sidereal_longitude),
    sun_nakshatra: nakshatraFromLongitude(bodies.Sun.sidereal_longitude),
    yoga: { index: Math.floor(yogaLon / NAKSHATRA_SPAN) + 1, name: YOGA_NAMES[Math.floor(yogaLon / NAKSHATRA_SPAN)], longitude: yogaLon },
    karana: { index: karanaIndex + 1, name: karana },
    lunar_phase: phase,
    raw_reference: {
      sun_tropical_longitude: bodies.Sun.tropical_longitude,
      moon_tropical_longitude: bodies.Moon.tropical_longitude,
      moon_sidereal_longitude: bodies.Moon.sidereal_longitude,
    },
  };
}

export function findConjunctions(positions: ReturnType<typeof calculatePositions>, orb = 8) {
  const bodies = positions.raw_positions.filter((item) => item.graha !== "Ketu");
  const pairs = [];
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      let sep = Math.abs(bodies[i].sidereal_longitude - bodies[j].sidereal_longitude);
      if (sep > 180) sep = 360 - sep;
      if (sep <= orb) pairs.push({ bodies: [bodies[i].graha, bodies[j].graha], angular_separation_deg: Number(sep.toFixed(3)) });
    }
  }
  return pairs;
}

export function calculateTransits(datetime: string, days = 14, graha = "Moon", ayanamsha = "lahiri") {
  const start = new Date(datetime);
  const samples = [];
  const ingresses = [];
  let previous: string | null = null;
  for (let offset = 0; offset <= days; offset += 1) {
    const stamp = new Date(start.getTime() + offset * 86400000).toISOString();
    const positions = calculatePositions(stamp, ayanamsha);
    const body = positions.raw_positions.find((item) => item.graha === graha);
    if (!body) throw new Error(`Unknown graha: ${graha}`);
    samples.push({ timestamp_utc: positions.timestamp_utc, longitude: body.sidereal_longitude, sign: body.sign, motion: body.motion });
    if (previous && body.sign !== previous) ingresses.push({ timestamp_utc: positions.timestamp_utc, from_sign: previous, to_sign: body.sign });
    previous = body.sign;
  }
  return { graha, ayanamsha, start_utc: start.toISOString(), days, samples, ingresses };
}

export function traditionalAspects(positions: ReturnType<typeof calculatePositions>) {
  const bodies = positions.raw_positions;
  const matches = [];
  for (const source of bodies) {
    const sourceSign = Math.floor(normalizeDeg(source.longitude) / 30);
    for (const offset of TRADITIONAL_ASPECTS[source.graha] || [7]) {
      const targetSign = (sourceSign + offset - 1) % 12;
      for (const target of bodies) {
        if (target.graha === source.graha) continue;
        if (Math.floor(normalizeDeg(target.longitude) / 30) === targetSign) {
          matches.push({
            source: source.graha,
            target: target.graha,
            aspect_house: offset,
            system: "sign_based_drishti",
          });
        }
      }
    }
  }
  return matches;
}

export function matchRules(
  panchanga: ReturnType<typeof calculatePanchanga>,
  positions: ReturnType<typeof calculatePositions>,
  country?: string | null,
  datetime?: string,
) {
  const phase = panchanga.lunar_phase.phase_name;
  const moon = positions.raw_positions.find((item) => item.graha === "Moon")!;
  const jupiter = positions.raw_positions.find((item) => item.graha === "Jupiter")!;
  const saturn = positions.raw_positions.find((item) => item.graha === "Saturn")!;
  let jsSep = Math.abs(jupiter.sidereal_longitude - saturn.sidereal_longitude);
  if (jsSep > 180) jsSep = 360 - jsSep;
  const month = new Date(datetime || panchanga.timestamp_utc).getUTCMonth() + 1;
  const monsoon = month >= 6 && month <= 9;
  const aspectCount = traditionalAspects(positions).length;
  const matches = [];
  for (const rule of rules as Array<{
    rule_id: string;
    geographic_applicability: string;
    confidence_classification: string;
    expected_weather_variable: string;
    interpretation: string;
    conditions: { feature: string; values?: string[]; season?: string };
  }>) {
    if (rule.geographic_applicability === "india" && country && country.toLowerCase() !== "india") continue;
    const feature = rule.conditions.feature;
    let matched = false;
    if (feature === "lunar_phase_bucket") matched = Boolean(rule.conditions.values?.includes(phase));
    if (feature === "moon_nakshatra") {
      const seasonOk = rule.conditions.season !== "indian_monsoon" || monsoon;
      matched = seasonOk && Boolean(rule.conditions.values?.includes(panchanga.nakshatra.name));
    }
    if (feature === "jupiter_saturn_separation_deg") matched = jsSep < 8;
    if (feature === "traditional_aspect_count") matched = aspectCount > 0;
    if (feature === "moon_declination_abs_deg") matched = Math.abs(moon.declination || 0) >= 18;
    if (matched) {
      matches.push({
        rule_id: rule.rule_id,
        confidence_classification: rule.confidence_classification,
        expected_weather_variable: rule.expected_weather_variable,
        interpretation: rule.interpretation,
        disclaimer: "Hypothesis match only. Not an official weather warning.",
      });
    }
  }
  return matches;
}
