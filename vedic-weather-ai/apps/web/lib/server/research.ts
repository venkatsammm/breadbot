import { calculatePanchanga, calculatePositions, lunarPhase } from "@/lib/server/astro";
import { defaultHistoricalWindow, fetchForecast, fetchHistorical, type Location } from "@/lib/server/weather";

type Row = Record<string, number | string>;

function sigmoid(value: number) {
  return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, value))));
}

function standardize(rows: number[][]) {
  const cols = rows[0].length;
  const means = Array(cols).fill(0);
  const stds = Array(cols).fill(1);
  for (let c = 0; c < cols; c += 1) {
    means[c] = rows.reduce((sum, row) => sum + row[c], 0) / rows.length;
    const variance = rows.reduce((sum, row) => sum + (row[c] - means[c]) ** 2, 0) / rows.length;
    stds[c] = Math.sqrt(variance) || 1;
  }
  return {
    means,
    stds,
    transform: (row: number[]) => row.map((value, index) => (value - means[index]) / stds[index]),
  };
}

function fitLogistic(x: number[][], y: number[]) {
  const weights = Array(x[0].length + 1).fill(0);
  for (let step = 0; step < 250; step += 1) {
    const grad = Array(weights.length).fill(0);
    for (let i = 0; i < x.length; i += 1) {
      const z = weights[0] + x[i].reduce((sum, value, index) => sum + value * weights[index + 1], 0);
      const err = sigmoid(z) - y[i];
      grad[0] += err;
      x[i].forEach((value, index) => {
        grad[index + 1] += err * value;
      });
    }
    weights.forEach((_, index) => {
      weights[index] -= (0.1 * grad[index]) / x.length;
    });
  }
  return weights;
}

function predict(weights: number[], row: number[]) {
  return sigmoid(weights[0] + row.reduce((sum, value, index) => sum + value * weights[index + 1], 0));
}

function brier(probs: number[], outcomes: number[]) {
  return probs.reduce((sum, prob, index) => sum + (prob - outcomes[index]) ** 2, 0) / probs.length;
}

function classify(probs: number[], outcomes: number[]) {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  probs.forEach((prob, index) => {
    const pred = prob >= 0.5 ? 1 : 0;
    if (pred === 1 && outcomes[index] === 1) tp += 1;
    else if (pred === 1) fp += 1;
    else if (outcomes[index] === 1) fn += 1;
    else tn += 1;
  });
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  return {
    brier_score: Number(brier(probs, outcomes).toFixed(4)),
    accuracy: Number(((tp + tn) / outcomes.length).toFixed(4)),
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    f1: Number((precision + recall ? (2 * precision * recall) / (precision + recall) : 0).toFixed(4)),
  };
}

function mae(actual: number[], predicted: number[]) {
  const err = actual.reduce((sum, value, index) => sum + Math.abs(value - predicted[index]), 0) / actual.length;
  const rmse = Math.sqrt(actual.reduce((sum, value, index) => sum + (value - predicted[index]) ** 2, 0) / actual.length);
  return { mae: Number(err.toFixed(4)), rmse: Number(rmse.toFixed(4)) };
}

function fitRidge(x: number[][], y: number[], lambda = 1) {
  const n = x.length;
  const d = x[0].length + 1;
  const xtx = Array.from({ length: d }, () => Array(d).fill(0));
  const xty = Array(d).fill(0);
  for (let i = 0; i < n; i += 1) {
    const row = [1, ...x[i]];
    for (let a = 0; a < d; a += 1) {
      xty[a] += row[a] * y[i];
      for (let b = 0; b < d; b += 1) xtx[a][b] += row[a] * row[b];
    }
  }
  for (let i = 1; i < d; i += 1) xtx[i][i] += lambda;
  const aug = xtx.map((row, index) => [...row, xty[index]]);
  for (let col = 0; col < d; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < d; row += 1) if (Math.abs(aug[row][col]) > Math.abs(aug[pivot][col])) pivot = row;
    [aug[col], aug[pivot]] = [aug[pivot], aug[col]];
    const diag = aug[col][col] || 1e-9;
    for (let j = col; j <= d; j += 1) aug[col][j] /= diag;
    for (let row = 0; row < d; row += 1) {
      if (row === col) continue;
      const factor = aug[row][col];
      for (let j = col; j <= d; j += 1) aug[row][j] -= factor * aug[col][j];
    }
  }
  return aug.map((row) => row[d]);
}

function predictRidge(weights: number[], row: number[]) {
  return weights[0] + row.reduce((sum, value, index) => sum + value * weights[index + 1], 0);
}

export async function runExperiment(location: Location, start: string, end: string, threshold: number) {
  const history = await fetchHistorical(location, start, end);
  const daily = history.daily;
  const rows: Row[] = [];
  for (let i = 3; i < daily.time.length; i += 1) {
    const precip = daily.precipitation_sum[i];
    if (precip == null) continue;
    const stamp = `${daily.time[i]}T12:00:00Z`;
    const panchanga = calculatePanchanga(stamp, location.latitude, location.longitude);
    const positions = calculatePositions(stamp);
    const phase = lunarPhase(positions);
    const month = Number(daily.time[i].slice(5, 7));
    rows.push({
      date: daily.time[i],
      precipitation_mm: precip,
      rain_event: precip >= threshold ? 1 : 0,
      precip_lag1: daily.precipitation_sum[i - 1] ?? 0,
      humidity: daily.relative_humidity_2m_mean?.[i] ?? 0,
      pressure: daily.pressure_msl_mean?.[i] ?? 0,
      wind: daily.wind_speed_10m_max?.[i] ?? 0,
      temp: daily.temperature_2m_mean?.[i] ?? 0,
      month_sin: Math.sin((2 * Math.PI * month) / 12),
      month_cos: Math.cos((2 * Math.PI * month) / 12),
      moon_phase_sin: Math.sin((phase.phase_angle_deg * Math.PI) / 180),
      moon_phase_cos: Math.cos((phase.phase_angle_deg * Math.PI) / 180),
      tithi_index: panchanga.tithi.index,
      nakshatra_index: panchanga.nakshatra.index,
      yoga_index: panchanga.yoga.index,
    });
  }
  if (rows.length < 40) throw new Error("Not enough historical rows to run a chronological holdout");
  const trainEnd = Math.floor(rows.length * 0.7);
  const validEnd = Math.floor(rows.length * 0.85);
  const train = rows.slice(0, trainEnd);
  const test = rows.slice(validEnd);
  const weatherKeys = ["precip_lag1", "humidity", "pressure", "wind", "temp", "month_sin", "month_cos"];
  const astroKeys = ["moon_phase_sin", "moon_phase_cos", "tithi_index", "nakshatra_index", "yoga_index"];
  const matrix = (set: Row[], keys: string[]) => set.map((row) => keys.map((key) => Number(row[key])));
  const outcomes = test.map((row) => Number(row.rain_event));
  const clim = train.reduce((sum, row) => sum + Number(row.rain_event), 0) / train.length;
  const models: Record<string, string[]> = {
    B_weather_only: weatherKeys,
    C_astro_only: astroKeys,
    D_combined: [...weatherKeys, ...astroKeys],
  };
  const classification: Record<string, ReturnType<typeof classify>> = {
    A_climatology: classify(test.map(() => clim), outcomes),
  };
  const regression: Record<string, { mae: number; rmse: number }> = {
    A_climatology: mae(test.map((row) => Number(row.precipitation_mm)), test.map(() => train.reduce((sum, row) => sum + Number(row.precipitation_mm), 0) / train.length)),
  };
  for (const [name, keys] of Object.entries(models)) {
    const scaler = standardize(matrix(train, keys));
    const weights = fitLogistic(matrix(train, keys).map(scaler.transform), train.map((row) => Number(row.rain_event)));
    classification[name] = classify(matrix(test, keys).map((row) => predict(weights, scaler.transform(row))), outcomes);
    const ridge = fitRidge(matrix(train, keys).map(scaler.transform), train.map((row) => Number(row.precipitation_mm)));
    regression[name] = mae(
      test.map((row) => Number(row.precipitation_mm)),
      matrix(test, keys).map((row) => predictRidge(ridge, scaler.transform(row))),
    );
  }
  const monthly: Record<string, number> = {};
  for (const row of rows) {
    const month = String(row.date).slice(0, 7);
    monthly[month] = (monthly[month] || 0) + Number(row.precipitation_mm);
  }
  const improvement = Number((classification.B_weather_only.brier_score - classification.D_combined.brier_score).toFixed(4));
  const added = improvement > 0.005;
  return {
    experiment_id: `exp_${Math.random().toString(16).slice(2, 12)}`,
    conclusion: added
      ? "On this chronological holdout, adding astro variables improved the Brier score relative to the weather-only model."
      : "On this chronological holdout, astro variables did not produce a meaningful Brier-score improvement over the weather-only model. The platform records that result rather than treating traditional rules as confirmed.",
    split: {
      method: "chronological",
      train_rows: train.length,
      validation_rows: validEnd - trainEnd,
      test_rows: test.length,
      train_end: train[train.length - 1]?.date,
      test_start: test[0]?.date,
    },
    classification,
    regression,
    critical_comparison: {
      models: ["B_weather_only", "D_combined"],
      brier_improvement_of_D_over_B: improvement,
      astro_added_value: added,
      threshold_used: 0.005,
    },
    monthly_rainfall: Object.entries(monthly).map(([month, precipitation_mm]) => ({
      month,
      precipitation_mm: Number(precipitation_mm.toFixed(2)),
    })),
    sources: [history.source, "Astronomy Engine", "Configurable Vedic rule registry"],
  };
}

const WEATHER_KEYS = ["precip_lag1", "humidity", "pressure", "wind", "temp", "month_sin", "month_cos"];
const ASTRO_KEYS = ["moon_phase_sin", "moon_phase_cos", "tithi_index", "nakshatra_index", "yoga_index"];
const COMBINED_KEYS = [...WEATHER_KEYS, ...ASTRO_KEYS];

type CombinedModel = {
  scaler: ReturnType<typeof standardize>;
  logistic: number[];
  ridge: number[];
  trained_through: string;
  rows: number;
};

const modelCache = new Map<string, { expires: number; model: CombinedModel }>();

function featureRow(date: string, precipLag1: number, humidity: number, pressure: number, wind: number, temp: number, location: Location): number[] {
  const stamp = `${date}T12:00:00Z`;
  const panchanga = calculatePanchanga(stamp, location.latitude, location.longitude);
  const phase = lunarPhase(calculatePositions(stamp));
  const month = Number(date.slice(5, 7));
  const values: Record<string, number> = {
    precip_lag1: precipLag1,
    humidity,
    pressure,
    wind,
    temp,
    month_sin: Math.sin((2 * Math.PI * month) / 12),
    month_cos: Math.cos((2 * Math.PI * month) / 12),
    moon_phase_sin: Math.sin((phase.phase_angle_deg * Math.PI) / 180),
    moon_phase_cos: Math.cos((phase.phase_angle_deg * Math.PI) / 180),
    tithi_index: panchanga.tithi.index,
    nakshatra_index: panchanga.nakshatra.index,
    yoga_index: panchanga.yoga.index,
  };
  return COMBINED_KEYS.map((key) => values[key]);
}

async function trainCombined(location: Location): Promise<CombinedModel> {
  const cached = modelCache.get(location.id);
  if (cached && cached.expires > Date.now()) return cached.model;
  const window = defaultHistoricalWindow(400);
  const history = await fetchHistorical(location, window.start, window.end);
  const daily = history.daily;
  const features: number[][] = [];
  const rain: number[] = [];
  const precip: number[] = [];
  for (let i = 1; i < daily.time.length; i += 1) {
    const amount = daily.precipitation_sum[i];
    if (amount == null) continue;
    features.push(featureRow(
      daily.time[i],
      Number(daily.precipitation_sum[i - 1] ?? 0),
      Number(daily.relative_humidity_2m_mean?.[i] ?? 0),
      Number(daily.pressure_msl_mean?.[i] ?? 0),
      Number(daily.wind_speed_10m_max?.[i] ?? 0),
      Number(daily.temperature_2m_mean?.[i] ?? 0),
      location,
    ));
    rain.push(amount >= 1 ? 1 : 0);
    precip.push(Number(amount));
  }
  if (features.length < 40) throw new Error("Not enough historical rows to train the combined prediction");
  const scaler = standardize(features);
  const scaled = features.map(scaler.transform);
  const model = {
    scaler,
    logistic: fitLogistic(scaled, rain),
    ridge: fitRidge(scaled, precip),
    trained_through: String(daily.time[daily.time.length - 1]),
    rows: features.length,
  };
  modelCache.set(location.id, { expires: Date.now() + 6 * 3600000, model });
  return model;
}

function localDate(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export async function predictCombined(location: Location, datetime?: string | null) {
  const model = await trainCombined(location);
  const forecast = await fetchForecast(location, 2);
  const daily = forecast.daily || {};
  const dates: string[] = daily.time || [];
  const wanted = localDate(datetime || new Date().toISOString(), location.timezone);
  let index = dates.indexOf(wanted);
  if (index < 0) index = dates.findIndex((date) => date >= wanted);
  if (index < 0) index = dates.length - 1;
  if (index < 0) throw new Error("No forecast day is available for this prediction");
  const date = dates[index];
  const row = featureRow(
    date,
    Number(index > 0 ? daily.precipitation_sum?.[index - 1] ?? 0 : 0),
    Number(daily.relative_humidity_2m_mean?.[index] ?? 0),
    Number(daily.pressure_msl_mean?.[index] ?? 0),
    Number(daily.wind_speed_10m_max?.[index] ?? 0),
    Number(daily.temperature_2m_mean?.[index] ?? 0),
    location,
  );
  const scaled = model.scaler.transform(row);
  const rainProbability = Number(predict(model.logistic, scaled).toFixed(3));
  const rainfallMm = Number(Math.max(0, predictRidge(model.ridge, scaled)).toFixed(2));
  const outcome = rainfallMm >= 0.1 || rainProbability >= 0.5 ? "rain" : "dry";
  const panchanga = calculatePanchanga(`${date}T12:00:00Z`, location.latitude, location.longitude);
  return {
    date,
    outcome,
    rainfall_mm: rainfallMm,
    rain_probability: rainProbability,
    summary: `${location.name}: ${outcome === "rain" ? "Rain" : "Dry"}, ${rainfallMm} mm, ${Math.round(rainProbability * 100)}% chance, with ${panchanga.tithi.name}, ${panchanga.nakshatra.name}, ${panchanga.yoga.name}.`,
    panchanga: {
      tithi: panchanga.tithi.name,
      nakshatra: panchanga.nakshatra.name,
      yoga: panchanga.yoga.name,
    },
    model: "combined_weather_astro",
    trained_rows: model.rows,
    trained_through: model.trained_through,
    weather_source: forecast.source,
  };
}
