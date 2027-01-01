export type Units = "metric" | "imperial";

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

export function formatLocal(utc: string, timeZone: string) {
  const date = new Date(utc);
  if (Number.isNaN(date.getTime())) return utc;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
