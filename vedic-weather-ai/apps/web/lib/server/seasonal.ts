import { fetchHistorical, type Location } from "./weather";

const USER_AGENT = "VedicWeatherAI/0.2 (published research dashboard)";
const cache = new Map<string, { at: number; payload: YearOutlook }>();
const CACHE_MS = 6 * 60 * 60 * 1000;

export type YearMonth = {
  month: string;
  label: string;
  rainfall_mm: number | null;
  rainfall_anomaly_mm: number | null;
  temperature_c: number | null;
  temperature_anomaly_c: number | null;
  typical_rainfall_mm: number | null;
  basis: "seasonal" | "typical";
};

export type YearOutlook = {
  location: Location;
  start_month: string;
  end_month: string;
  summary: string;
  months: YearMonth[];
  seasonal_through: string | null;
  typical_years: string;
  source: {
    seasonal: string;
    typical: string;
    note: string;
  };
};

type Json = Record<string, unknown>;

function asRecord(value: unknown): Json {
  return value && typeof value === "object" ? (value as Json) : {};
}

function localMonth(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${value("year")}-${value("month")}`;
}

function addMonths(month: string, count: number) {
  const [year, mon] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, mon - 1 + count, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(month: string) {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T12:00:00Z`));
}

function round1(value: number | null) {
  return value == null || !Number.isFinite(value) ? null : Math.round(value * 10) / 10;
}

function num(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

async function getJson(url: string, params: Record<string, string>) {
  const target = new URL(url);
  Object.entries(params).forEach(([key, value]) => target.searchParams.set(key, value));
  const response = await fetch(target, { headers: { "User-Agent": USER_AGENT }, cache: "no-store" });
  if (!response.ok) throw new Error(`${target.host} returned ${response.status}`);
  return response.json();
}

function typicalYears() {
  const endYear = new Date().getUTCFullYear() - 1;
  return { start: `${endYear - 4}-01-01`, end: `${endYear}-12-31`, label: `${endYear - 4}–${endYear}` };
}

function monthlyTypical(daily: { time?: string[]; precipitation_sum?: Array<number | null>; temperature_2m_mean?: Array<number | null> }) {
  const rain = new Map<string, number[]>();
  const temp = new Map<string, number[]>();
  const times = daily.time || [];
  const yearRain = new Map<string, number>();
  const yearTemp = new Map<string, { sum: number; n: number }>();
  times.forEach((day, index) => {
    const key = day.slice(0, 7);
    const precip = daily.precipitation_sum?.[index];
    if (typeof precip === "number" && Number.isFinite(precip)) yearRain.set(key, (yearRain.get(key) || 0) + precip);
    const mean = daily.temperature_2m_mean?.[index];
    if (typeof mean === "number" && Number.isFinite(mean)) {
      const bucket = yearTemp.get(key) || { sum: 0, n: 0 };
      bucket.sum += mean;
      bucket.n += 1;
      yearTemp.set(key, bucket);
    }
  });
  yearRain.forEach((total, key) => {
    const month = key.slice(5);
    rain.set(month, [...(rain.get(month) || []), total]);
  });
  yearTemp.forEach((bucket, key) => {
    if (!bucket.n) return;
    const month = key.slice(5);
    temp.set(month, [...(temp.get(month) || []), bucket.sum / bucket.n]);
  });
  const average = (values: number[] | undefined) => (values && values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
  return { rain: (month: string) => average(rain.get(month)), temp: (month: string) => average(temp.get(month)) };
}

async function fetchSeasonal(location: Location) {
  const data = asRecord(
    await getJson("https://seasonal-api.open-meteo.com/v1/seasonal", {
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      monthly: "precipitation_mean,precipitation_anomaly,temperature_2m_mean,temperature_2m_anomaly",
      forecast_days: "217",
      timezone: location.timezone,
    }),
  );
  const monthly = asRecord(data.monthly);
  const times = (monthly.time as string[]) || [];
  const rows = new Map<string, { rainfall: number | null; anomaly: number | null; temperature: number | null; tempAnomaly: number | null }>();
  times.forEach((stamp, index) => {
    const rainfall = num((monthly.precipitation_mean as unknown[])?.[index]);
    if (rainfall == null) return;
    rows.set(stamp.slice(0, 7), {
      rainfall,
      anomaly: num((monthly.precipitation_anomaly as unknown[])?.[index]),
      temperature: num((monthly.temperature_2m_mean as unknown[])?.[index]),
      tempAnomaly: num((monthly.temperature_2m_anomaly as unknown[])?.[index]),
    });
  });
  return rows;
}

function outlookSentence(location: Location, months: YearMonth[], seasonalThrough: string | null, typicalLabel: string) {
  const seasonal = months.filter((month) => month.basis === "seasonal" && month.rainfall_mm != null);
  const wettest = seasonal.reduce<YearMonth | null>((best, month) => (!best || (month.rainfall_mm || 0) > (best.rainfall_mm || 0) ? month : best), null);
  const drier = seasonal.filter((month) => (month.rainfall_anomaly_mm || 0) <= -5).length;
  const wetter = seasonal.filter((month) => (month.rainfall_anomaly_mm || 0) >= 5).length;
  const tone = drier > wetter ? "drier than the model average" : wetter > drier ? "wetter than the model average" : "close to the model average";
  const seasonalPart = seasonalThrough && wettest
    ? `Through ${monthLabel(seasonalThrough)}, the seasonal outlook is ${tone}, with the wettest month ${wettest.label} at ${wettest.rainfall_mm} mm.`
    : "The seasonal model did not return a monthly outlook.";
  return `${location.name}: ${seasonalPart} Later months use typical rainfall from ${typicalLabel}.`;
}

export async function yearOutlook(location: Location): Promise<YearOutlook> {
  const cached = cache.get(location.id);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.payload;

  const start = localMonth(location.timezone);
  const window = typicalYears();
  const [seasonal, history] = await Promise.all([
    fetchSeasonal(location).catch(() => new Map()),
    fetchHistorical(location, window.start, window.end),
  ]);
  const typical = monthlyTypical(history.daily || {});
  const months: YearMonth[] = [];
  let seasonalThrough: string | null = null;
  for (let index = 0; index < 12; index += 1) {
    const month = addMonths(start, index);
    const forecast = seasonal.get(month);
    const typicalRain = round1(typical.rain(month.slice(5)));
    if (forecast) {
      seasonalThrough = month;
      months.push({
        month,
        label: monthLabel(month),
        rainfall_mm: round1(forecast.rainfall),
        rainfall_anomaly_mm: round1(forecast.anomaly),
        temperature_c: round1(forecast.temperature),
        temperature_anomaly_c: round1(forecast.tempAnomaly),
        typical_rainfall_mm: typicalRain,
        basis: "seasonal",
      });
    } else {
      months.push({
        month,
        label: monthLabel(month),
        rainfall_mm: typicalRain,
        rainfall_anomaly_mm: null,
        temperature_c: round1(typical.temp(month.slice(5))),
        temperature_anomaly_c: null,
        typical_rainfall_mm: typicalRain,
        basis: "typical",
      });
    }
  }
  const payload: YearOutlook = {
    location,
    start_month: start,
    end_month: addMonths(start, 11),
    summary: outlookSentence(location, months, seasonalThrough, window.label),
    months,
    seasonal_through: seasonalThrough,
    typical_years: window.label,
    source: {
      seasonal: "ECMWF SEAS5 via Open-Meteo",
      typical: `Open-Meteo historical archive, ${window.label}`,
      note: "Seasonal values are a 36 km area outlook and are not bias-corrected. They are not a day-by-day forecast. Months past the seasonal range use the average of the last five complete years.",
    },
  };
  cache.set(location.id, { at: Date.now(), payload });
  return payload;
}
