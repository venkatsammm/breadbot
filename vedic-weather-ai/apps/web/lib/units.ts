export type Units = "metric" | "imperial";

export function displayTemp(value: number | null | undefined, units: Units) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  const amount = units === "imperial" ? (Number(value) * 9) / 5 + 32 : Number(value);
  return `${Math.round(amount)}°`;
}

export function formatTemp(value: number | null | undefined, units: Units) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  if (units === "imperial") return `${((Number(value) * 9) / 5 + 32).toFixed(1)} °F`;
  return `${Number(value).toFixed(1)} °C`;
}

export function formatWind(value: number | null | undefined, units: Units) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  if (units === "imperial") return `${(Number(value) * 0.621371).toFixed(1)} mph`;
  return `${Number(value).toFixed(1)} km/h`;
}

export function formatRain(value: number | null | undefined, units: Units) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  if (units === "imperial") return `${(Number(value) / 25.4).toFixed(2)} in`;
  return `${Number(value).toFixed(1)} mm`;
}

export function localDateTimeValue(utc: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utc));
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "00";
  const hour = value("hour") === "24" ? "00" : value("hour");
  return `${value("year")}-${value("month")}-${value("day")}T${hour}:${value("minute")}`;
}

export function localHourKey(utc: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utc));
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "00";
  return `${value("year")}-${value("month")}-${value("day")}T${value("hour")}`;
}

export function zonedLocalToUtc(local: string, timeZone: string) {
  if (/Z$|[+-]\d\d:\d\d$/.test(local)) return new Date(local).toISOString();
  const target = local.slice(0, 16);
  const wanted = Date.parse(`${target}:00Z`);
  let utc = wanted;
  for (let i = 0; i < 4; i += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(utc));
    const value = (type: string) => parts.find((part) => part.type === type)?.value || "00";
    const hour = value("hour") === "24" ? "00" : value("hour");
    const shown = Date.parse(`${value("year")}-${value("month")}-${value("day")}T${hour}:${value("minute")}:00Z`);
    const delta = wanted - shown;
    if (!Number.isFinite(delta) || delta === 0) break;
    utc += delta;
  }
  return new Date(utc).toISOString();
}

export function formatLocal(utc: string, timeZone: string) {
  const date = new Date(utc);
  if (Number.isNaN(date.getTime())) return utc;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
