const MET_LABELS: Record<string, string> = {
  clearsky: "Clear",
  fair: "Mostly clear",
  partlycloudy: "Partly cloudy",
  cloudy: "Cloudy",
  fog: "Fog",
  lightrain: "Light rain",
  rain: "Rain",
  heavyrain: "Heavy rain",
  lightrainshowers: "Light showers",
  rainshowers: "Showers",
  heavyrainshowers: "Heavy showers",
  thunderstorm: "Thunderstorm",
};

export function conditionLabel(code: unknown, cloudCover?: number | null) {
  if (typeof code === "string" && code.trim()) {
    const key = code.toLowerCase().replace(/_(day|night|polartwilight)$/g, "");
    if (MET_LABELS[key]) return MET_LABELS[key];
    return code.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
  const value = code == null || code === "" ? Number.NaN : Number(code);
  if (Number.isFinite(value)) {
    if (value === 0) return "Clear";
    if (value === 1) return "Mainly clear";
    if (value === 2) return "Partly cloudy";
    if (value === 3) return "Cloudy";
    if (value === 45 || value === 48) return "Fog";
    if (value >= 51 && value <= 57) return "Drizzle";
    if (value >= 61 && value <= 67) return "Rain";
    if (value >= 71 && value <= 77) return "Snow";
    if (value >= 80 && value <= 82) return "Showers";
    if (value >= 95) return "Thunderstorm";
  }
  if (cloudCover == null) return "Conditions unavailable";
  if (cloudCover < 20) return "Clear";
  if (cloudCover < 60) return "Partly cloudy";
  return "Cloudy";
}

export function conditionKind(code: unknown, cloudCover?: number | null, precipitation?: number | null) {
  const raw = typeof code === "string" ? code.toLowerCase() : "";
  const label = conditionLabel(code, cloudCover).toLowerCase();
  if ((precipitation ?? 0) >= 0.5 || label.includes("rain") || label.includes("shower") || label.includes("drizzle") || label.includes("thunder")) {
    return "rain";
  }
  if (label.includes("cloud") || label.includes("fog") || label.includes("overcast")) return "cloud";
  if (raw.includes("night")) return "night";
  return "sun";
}

export function windDirection(degrees: number | null | undefined) {
  if (degrees == null || Number.isNaN(Number(degrees))) return "";
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return points[Math.round(Number(degrees) / 45) % 8];
}

