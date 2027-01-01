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

function fitLogistic(x: number[][], y: number[], lambda = 0.05) {
  const weights = Array(x[0].length + 1).fill(0);
  for (let step = 0; step < 400; step += 1) {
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
      const penalty = index === 0 ? 0 : lambda * weights[index];
      weights[index] -= 0.15 * (grad[index] / x.length + penalty);
    });
  }
  return weights;
}

function logit(probability: number) {
  const clipped = Math.min(1 - 1e-6, Math.max(1e-6, probability));
  return Math.log(clipped / (1 - clipped));
}

function fitPlatt(probs: number[], outcomes: number[]) {
  if (new Set(outcomes).size < 2) return { a: 1, b: 0 };
  const weights = fitLogistic(probs.map((prob) => [logit(prob)]), outcomes, 0.01);
  return { a: weights[1], b: weights[0] };
}

function applyPlatt(prob: number, platt: { a: number; b: number }) {
  return sigmoid(platt.a * logit(prob) + platt.b);
}

function logLoss(probs: number[], outcomes: number[]) {
  const loss = probs.reduce((sum, prob, index) => {
    const clipped = Math.min(1 - 1e-6, Math.max(1e-6, prob));
    return sum - (outcomes[index] * Math.log(clipped) + (1 - outcomes[index]) * Math.log(1 - clipped));
  }, 0) / probs.length;
  return Number(loss.toFixed(4));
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
    log_loss: logLoss(probs, outcomes),
    prevalence: Number((outcomes.reduce((sum, value) => sum + value, 0) / outcomes.length).toFixed(4)),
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


const WEATHER_KEYS = ["precip_lag1", "humidity", "pressure", "wind", "temp", "month_sin", "month_cos"];
const ASTRO_KEYS = [
  "moon_phase_sin",
  "moon_phase_cos",
  "tithi_sin",
  "tithi_cos",
  "nakshatra_sin",
  "nakshatra_cos",
  "yoga_sin",
  "yoga_cos",
];
const COMBINED_KEYS = [...WEATHER_KEYS, ...ASTRO_KEYS];
const PLACEBO_SHIFT_DAYS = 14;

type DailyHistory = {
  time: string[];
  precipitation_sum: Array<number | null>;
  relative_humidity_2m_mean?: Array<number | null>;
  pressure_msl_mean?: Array<number | null>;
  wind_speed_10m_max?: Array<number | null>;
  temperature_2m_mean?: Array<number | null>;
};

function finite(value: number | null | undefined) {
  return value == null || Number.isNaN(Number(value)) ? null : Number(value);
}

function astroFeatures(date: string, location: Location) {
  const stamp = `${date}T12:00:00Z`;
  const panchanga = calculatePanchanga(stamp, location.latitude, location.longitude);
  const phase = lunarPhase(calculatePositions(stamp));
  const tithi = panchanga.tithi.index;
  const nakshatra = panchanga.nakshatra.index;
  const yoga = panchanga.yoga.index;
  return {
    moon_phase_sin: Math.sin((phase.phase_angle_deg * Math.PI) / 180),
    moon_phase_cos: Math.cos((phase.phase_angle_deg * Math.PI) / 180),
    tithi_sin: Math.sin((2 * Math.PI * (tithi - 1)) / 30),
    tithi_cos: Math.cos((2 * Math.PI * (tithi - 1)) / 30),
    nakshatra_sin: Math.sin((2 * Math.PI * (nakshatra - 1)) / 27),
    nakshatra_cos: Math.cos((2 * Math.PI * (nakshatra - 1)) / 27),
    yoga_sin: Math.sin((2 * Math.PI * (yoga - 1)) / 27),
    yoga_cos: Math.cos((2 * Math.PI * (yoga - 1)) / 27),
    tithi: panchanga.tithi.name,
    nakshatra: panchanga.nakshatra.name,
    yoga: panchanga.yoga.name,
  };
}

function buildRows(daily: DailyHistory, location: Location, threshold: number) {
  const rows: Row[] = [];
  for (let i = 2; i < daily.time.length; i += 1) {
    const precip = finite(daily.precipitation_sum[i]);
    const lag = finite(daily.precipitation_sum[i - 1]);
    const humidity = finite(daily.relative_humidity_2m_mean?.[i - 1]);
    const pressure = finite(daily.pressure_msl_mean?.[i - 1]);
    const wind = finite(daily.wind_speed_10m_max?.[i - 1]);
    const temp = finite(daily.temperature_2m_mean?.[i - 1]);
    if (precip == null || lag == null || humidity == null || pressure == null || wind == null || temp == null) continue;
    const month = Number(daily.time[i].slice(5, 7));
    const astro = astroFeatures(daily.time[i], location);
    rows.push({
      date: daily.time[i],
      precipitation_mm: precip,
      rain_event: precip >= threshold ? 1 : 0,
      heavy_event: precip >= 10 ? 1 : 0,
      precip_lag1: lag,
      humidity,
      pressure,
      wind,
      temp,
      month_sin: Math.sin((2 * Math.PI * month) / 12),
      month_cos: Math.cos((2 * Math.PI * month) / 12),
      ...astro,
    });
  }
  return rows;
}

function matrix(set: Row[], keys: string[]) {
  return set.map((row) => keys.map((key) => Number(row[key])));
}

function scoreClassifier(train: Row[], valid: Row[], test: Row[], keys: string[], label: string) {
  const scaler = standardize(matrix(train, keys));
  const weights = fitLogistic(matrix(train, keys).map(scaler.transform), train.map((row) => Number(row[label])));
  const rawValid = matrix(valid, keys).map((row) => predict(weights, scaler.transform(row)));
  const platt = fitPlatt(rawValid, valid.map((row) => Number(row[label])));
  const probs = matrix(test, keys).map((row) => applyPlatt(predict(weights, scaler.transform(row)), platt));
  return { probs, scaler, weights, platt };
}

function hurdleAmount(train: Row[], keys: string[], scaler: ReturnType<typeof standardize>, probability: number, row: number[]) {
  const rainy = train.filter((item) => Number(item.precipitation_mm) >= 0.1);
  if (rainy.length < 12) {
    const ridge = fitRidge(matrix(train, keys).map(scaler.transform), train.map((item) => Number(item.precipitation_mm)));
    return Math.max(0, predictRidge(ridge, scaler.transform(row)));
  }
  const ridge = fitRidge(matrix(rainy, keys).map(scaler.transform), rainy.map((item) => Math.log1p(Number(item.precipitation_mm))));
  const conditional = Math.max(0, Math.expm1(predictRidge(ridge, scaler.transform(row))));
  return probability * conditional;
}

function bootstrapDelta(weather: number[], combined: number[], outcomes: number[], block = 7, draws = 200) {
  const deltas: number[] = [];
  const n = outcomes.length;
  for (let draw = 0; draw < draws; draw += 1) {
    const indexes: number[] = [];
    while (indexes.length < n) {
      const start = Math.floor(Math.random() * n);
      for (let offset = 0; offset < block && indexes.length < n; offset += 1) indexes.push((start + offset) % n);
    }
    const w = indexes.map((index) => weather[index]);
    const c = indexes.map((index) => combined[index]);
    const y = indexes.map((index) => outcomes[index]);
    deltas.push(brier(w, y) - brier(c, y));
  }
  deltas.sort((a, b) => a - b);
  return {
    low: Number(deltas[Math.floor(draws * 0.05)].toFixed(4)),
    high: Number(deltas[Math.floor(draws * 0.95)].toFixed(4)),
  };
}

function placeboRows(rows: Row[]) {
  return rows.map((row, index) => {
    const source = rows[index - PLACEBO_SHIFT_DAYS];
    if (!source) return null;
    const next = { ...row };
    for (const key of ASTRO_KEYS) next[key] = source[key];
    return next;
  }).filter((row): row is Row => row != null);
}

export async function runExperiment(location: Location, start: string, end: string, threshold: number) {
  const history = await fetchHistorical(location, start, end);
  const rows = buildRows(history.daily as DailyHistory, location, threshold);
  if (rows.length < 80) throw new Error("Not enough complete historical rows to run a chronological holdout");
  const trainEnd = Math.floor(rows.length * 0.7);
  const validEnd = Math.floor(rows.length * 0.85);
  const train = rows.slice(0, trainEnd);
  const valid = rows.slice(trainEnd, validEnd);
  const test = rows.slice(validEnd);
  const outcomes = test.map((row) => Number(row.rain_event));
  const clim = train.reduce((sum, row) => sum + Number(row.rain_event), 0) / train.length;
  const climAmount = train.reduce((sum, row) => sum + Number(row.precipitation_mm), 0) / train.length;
  const persistence = test.map((row) => (Number(row.precip_lag1) >= threshold ? 1 : 0));
  const models: Record<string, string[]> = {
    M1_weather_only: WEATHER_KEYS,
    M2_astro_only: ASTRO_KEYS,
    M3_combined: COMBINED_KEYS,
  };
  const classification: Record<string, ReturnType<typeof classify>> = {
    M0_climatology: classify(test.map(() => clim), outcomes),
    M0_persistence: classify(persistence, outcomes),
  };
  const regression: Record<string, { mae: number; rmse: number }> = {
    M0_climatology: mae(test.map((row) => Number(row.precipitation_mm)), test.map(() => climAmount)),
    M0_persistence: mae(test.map((row) => Number(row.precipitation_mm)), test.map((row) => Number(row.precip_lag1))),
  };
  const scored: Record<string, number[]> = {};
  for (const [name, keys] of Object.entries(models)) {
    const fitted = scoreClassifier(train, valid, test, keys, "rain_event");
    scored[name] = fitted.probs;
    classification[name] = classify(fitted.probs, outcomes);
    const amounts = test.map((row, index) => hurdleAmount(train, keys, fitted.scaler, fitted.probs[index], keys.map((key) => Number(row[key]))));
    regression[name] = mae(test.map((row) => Number(row.precipitation_mm)), amounts);
  }
  const placebo = placeboRows(rows);
  const placeboTrain = placebo.filter((row) => String(row.date) <= String(train[train.length - 1].date));
  const placeboValid = placebo.filter((row) => String(row.date) > String(train[train.length - 1].date) && String(row.date) <= String(valid[valid.length - 1].date));
  const placeboTest = placebo.filter((row) => String(row.date) >= String(test[0].date));
  if (placeboTrain.length > 20 && placeboValid.length > 8 && placeboTest.length > 8) {
    const fitted = scoreClassifier(placeboTrain, placeboValid, placeboTest, COMBINED_KEYS, "rain_event");
    classification.M4_placebo = classify(fitted.probs, placeboTest.map((row) => Number(row.rain_event)));
    scored.M4_placebo = fitted.probs;
  }
  const improvement = Number((classification.M1_weather_only.brier_score - classification.M3_combined.brier_score).toFixed(4));
  const interval = bootstrapDelta(scored.M1_weather_only, scored.M3_combined, outcomes);
  const placeboDates = new Set(placeboTest.map((row) => String(row.date)));
  const paired = test.map((row, index) => ({ row, index })).filter((item) => placeboDates.has(String(item.row.date)));
  const placeboGain = classification.M4_placebo && paired.length
    ? Number((
      brier(paired.map((item) => scored.M1_weather_only[item.index]), paired.map((item) => Number(item.row.rain_event)))
      - classification.M4_placebo.brier_score
    ).toFixed(4))
    : null;
  const added = improvement > 0.005 && interval.low > 0 && (placeboGain == null || improvement > placeboGain);
  const heavyOutcomes = test.map((row) => Number(row.heavy_event));
  const heavy = scoreClassifier(train, valid, test, WEATHER_KEYS, "heavy_event");
  const monthly: Record<string, number> = {};
  for (const row of rows) {
    const month = String(row.date).slice(0, 7);
    monthly[month] = (monthly[month] || 0) + Number(row.precipitation_mm);
  }
  return {
    experiment_id: `exp_${Math.random().toString(16).slice(2, 12)}`,
    target: {
      rain_occurrence_mm: threshold,
      heavy_rain_mm: 10,
      horizon: "next local day, using only weather observed on the previous day",
    },
    conclusion: added
      ? "On this chronological holdout, the combined model beat the weather-only model, and the gain was larger than the time-shifted placebo."
      : "On this chronological holdout, astro features did not show a robust gain over the weather-only model. Astronomy stays calendar context and is not used to change the rainfall prediction.",
    split: {
      method: "chronological train / validation / test",
      train_rows: train.length,
      validation_rows: valid.length,
      test_rows: test.length,
      train_end: train[train.length - 1]?.date,
      validation_end: valid[valid.length - 1]?.date,
      test_start: test[0]?.date,
      leakage_control: "Weather predictors come from the previous day. Scalers and calibration use only earlier partitions.",
    },
    classification,
    regression,
    heavy_rain: {
      weather_only: classify(heavy.probs, heavyOutcomes),
      prevalence: Number((heavyOutcomes.reduce((sum, value) => sum + value, 0) / heavyOutcomes.length).toFixed(4)),
    },
    critical_comparison: {
      models: ["M1_weather_only", "M3_combined", "M4_placebo"],
      brier_improvement_of_D_over_B: improvement,
      brier_improvement_ci: interval,
      placebo_brier_improvement: placeboGain,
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

type ServedModel = {
  keys: string[];
  scaler: ReturnType<typeof standardize>;
  logistic: number[];
  platt: { a: number; b: number };
  train: Row[];
  residual: number;
  promoted: boolean;
  comparison: { improvement: number; low: number; high: number };
  trained_through: string;
  rows: number;
};

const modelCache = new Map<string, { expires: number; model: ServedModel }>();

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] || 0;
}

async function trainServed(location: Location): Promise<ServedModel> {
  const cached = modelCache.get(location.id);
  if (cached && cached.expires > Date.now()) return cached.model;
  const window = defaultHistoricalWindow(400);
  const history = await fetchHistorical(location, window.start, window.end);
  const rows = buildRows(history.daily as DailyHistory, location, 0.1);
  if (rows.length < 80) throw new Error("Not enough historical rows to train the rainfall model");
  const trainEnd = Math.floor(rows.length * 0.7);
  const validEnd = Math.floor(rows.length * 0.85);
  const train = rows.slice(0, trainEnd);
  const valid = rows.slice(trainEnd, validEnd);
  const test = rows.slice(validEnd);
  const weather = scoreClassifier(train, valid, test, WEATHER_KEYS, "rain_event");
  const combined = scoreClassifier(train, valid, test, COMBINED_KEYS, "rain_event");
  const outcomes = test.map((row) => Number(row.rain_event));
  const improvement = brier(weather.probs, outcomes) - brier(combined.probs, outcomes);
  const interval = bootstrapDelta(weather.probs, combined.probs, outcomes);
  const promoted = improvement > 0.005 && interval.low > 0;
  const keys = promoted ? COMBINED_KEYS : WEATHER_KEYS;
  const scaler = standardize(matrix(train, keys));
  const logistic = fitLogistic(matrix(train, keys).map(scaler.transform), train.map((row) => Number(row.rain_event)));
  const validProbs = matrix(valid, keys).map((row) => predict(logistic, scaler.transform(row)));
  const platt = fitPlatt(validProbs, valid.map((row) => Number(row.rain_event)));
  const residuals = valid.map((row) => {
    const features = keys.map((key) => Number(row[key]));
    const probability = applyPlatt(predict(logistic, scaler.transform(features)), platt);
    return Math.abs(Number(row.precipitation_mm) - hurdleAmount(train, keys, scaler, probability, features));
  });
  const model = {
    keys,
    scaler,
    logistic,
    platt,
    train,
    residual: median(residuals),
    promoted,
    comparison: { improvement: Number(improvement.toFixed(4)), low: interval.low, high: interval.high },
    trained_through: String(rows[rows.length - 1].date),
    rows: rows.length,
  };
  modelCache.set(location.id, { expires: Date.now() + 6 * 3600000, model });
  return model;
}

function localDate(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

function forecastValue(series: Array<number | null> | undefined, index: number) {
  return finite(series?.[index]);
}

export async function predictCombined(location: Location, datetime?: string | null) {
  const model = await trainServed(location);
  const forecast = await fetchForecast(location, 2);
  const daily = (forecast.daily || {}) as DailyHistory;
  const dates: string[] = daily.time || [];
  const wanted = localDate(datetime || new Date().toISOString(), location.timezone);
  let index = dates.indexOf(wanted);
  if (index < 0) index = dates.findIndex((date) => date >= wanted);
  if (index < 0) index = dates.length - 1;
  if (index < 0) throw new Error("No forecast day is available for this prediction");
  const date = dates[index];
  let lagDaily = daily;
  let lagIndex = index - 1;
  if (lagIndex < 0) {
    const previous = new Date(`${date}T12:00:00Z`);
    previous.setUTCDate(previous.getUTCDate() - 1);
    const previousDate = previous.toISOString().slice(0, 10);
    const history = await fetchHistorical(location, previousDate, previousDate);
    lagDaily = history.daily as DailyHistory;
    lagIndex = Math.max(0, lagDaily.time.indexOf(previousDate));
  }
  const values: Record<string, number | null> = {
    precip_lag1: forecastValue(lagDaily.precipitation_sum, lagIndex),
    humidity: forecastValue(lagDaily.relative_humidity_2m_mean, lagIndex),
    pressure: forecastValue(lagDaily.pressure_msl_mean, lagIndex),
    wind: forecastValue(lagDaily.wind_speed_10m_max, lagIndex),
    temp: forecastValue(lagDaily.temperature_2m_mean, lagIndex),
  };
  const missing = Object.values(values).some((value) => value == null);
  const month = Number(date.slice(5, 7));
  const astro = astroFeatures(date, location);
  const filled: Record<string, number> = {
    precip_lag1: values.precip_lag1 ?? median(model.train.map((row) => Number(row.precip_lag1))),
    humidity: values.humidity ?? median(model.train.map((row) => Number(row.humidity))),
    pressure: values.pressure ?? median(model.train.map((row) => Number(row.pressure))),
    wind: values.wind ?? median(model.train.map((row) => Number(row.wind))),
    temp: values.temp ?? median(model.train.map((row) => Number(row.temp))),
    month_sin: Math.sin((2 * Math.PI * month) / 12),
    month_cos: Math.cos((2 * Math.PI * month) / 12),
    moon_phase_sin: astro.moon_phase_sin,
    moon_phase_cos: astro.moon_phase_cos,
    tithi_sin: astro.tithi_sin,
    tithi_cos: astro.tithi_cos,
    nakshatra_sin: astro.nakshatra_sin,
    nakshatra_cos: astro.nakshatra_cos,
    yoga_sin: astro.yoga_sin,
    yoga_cos: astro.yoga_cos,
  };
  const features = model.keys.map((key) => filled[key]);
  const probability = Number(applyPlatt(predict(model.logistic, model.scaler.transform(features)), model.platt).toFixed(3));
  const rainfallMm = Number(hurdleAmount(model.train, model.keys, model.scaler, probability, features).toFixed(2));
  const outcome = rainfallMm >= 0.1 || probability >= 0.5 ? "rain" : "dry";
  const modelName = model.promoted ? "combined_weather_astro" : "weather_only";
  return {
    date,
    outcome,
    rainfall_mm: rainfallMm,
    rain_probability: probability,
    expected_amount_mm: rainfallMm,
    probability,
    uncertainty: {
      lower: Number(Math.max(0, rainfallMm - model.residual).toFixed(2)),
      upper: Number((rainfallMm + model.residual).toFixed(2)),
    },
    summary: `${location.name}: ${outcome === "rain" ? "Rain" : "Dry"}, ${rainfallMm} mm, ${Math.round(probability * 100)}% chance, with ${astro.tithi}, ${astro.nakshatra}, ${astro.yoga}.`,
    panchanga: { tithi: astro.tithi, nakshatra: astro.nakshatra, yoga: astro.yoga },
    model: modelName,
    evidence_status: model.promoted ? "combined_model_holdout_gain" : "weather_model",
    model_version: "rain-24h-v2",
    data_quality: missing ? "partial" : "good",
    issue_time: new Date().toISOString(),
    valid_window: { start: date, end: date },
    target: "rainfall_ge_0.1mm_24h",
    astro_research_signal: {
      included_in_operational_prediction: model.promoted,
      status: model.promoted ? "holdout_gain" : "calendar_context",
      features: [astro.tithi, astro.nakshatra, astro.yoga],
      holdout_brier_improvement: model.comparison.improvement,
      holdout_interval: { low: model.comparison.low, high: model.comparison.high },
    },
    trained_rows: model.rows,
    trained_through: model.trained_through,
    weather_source: forecast.source,
  };
}

export async function modelRegistry(location: Location) {
  const model = await trainServed(location);
  return {
    models: [
      {
        model_id: model.promoted ? "combined_weather_astro" : "weather_only",
        version: "rain-24h-v2",
        target: "rainfall_ge_0.1mm_24h",
        status: model.promoted ? "combined_promoted_after_holdout" : "weather_only_operational",
        trained_through: model.trained_through,
        rows: model.rows,
        astro_included: model.promoted,
        holdout_brier_improvement: model.comparison.improvement,
      },
    ],
  };
}
