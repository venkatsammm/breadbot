"""Chronological astro-weather experiments with independent baselines."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.preprocessing import StandardScaler

from app.config import DEFAULT_AYANAMSHA, DEFAULT_RAIN_THRESHOLD_MM, MAX_RESEARCH_DAYS
from app.db import audit, save_experiment
from app.services.mathutil import brier_score
from app.services.panchanga import daily_astro_features
from app.services.rules import match_rules
from app.services.weather_engine import fetch_historical

WEATHER_FEATURES = [
    "precip_lag1",
    "precip_lag2",
    "precip_lag3",
    "humidity",
    "pressure",
    "wind",
    "temp",
    "cloud",
    "month_sin",
    "month_cos",
]
ASTRO_FEATURES = [
    "moon_phase_sin",
    "moon_phase_cos",
    "tithi_index",
    "nakshatra_index",
    "yoga_index",
    "moon_declination",
    "jupiter_saturn_separation_deg",
    "mars_saturn_separation_deg",
    "conjunction_count",
    "aspect_count",
    "retrograde_count",
    "mercury_retrograde",
    "rule_match_count",
]


def _daterange_ok(start: str, end: str) -> None:
    start_dt = datetime.fromisoformat(start)
    end_dt = datetime.fromisoformat(end)
    if end_dt < start_dt:
        raise ValueError("end_date must be on or after start_date")
    if (end_dt - start_dt).days + 1 > MAX_RESEARCH_DAYS:
        raise ValueError(f"Research window cannot exceed {MAX_RESEARCH_DAYS} days")


def build_research_frame(
    latitude: float,
    longitude: float,
    start_date: str,
    end_date: str,
    timezone_name: str,
    country: str | None,
    rain_threshold_mm: float,
    ayanamsha: str,
) -> pd.DataFrame:
    _daterange_ok(start_date, end_date)
    weather = fetch_historical(latitude, longitude, start_date, end_date, timezone_name)
    daily = weather["daily"]
    rows = []
    precip_series = daily["precipitation_sum"]
    for i, day in enumerate(daily["time"]):
        stamp = datetime.fromisoformat(day).replace(hour=12, tzinfo=timezone.utc)
        astro = daily_astro_features(
            stamp,
            latitude=latitude,
            longitude=longitude,
            ayanamsha=ayanamsha,
        )
        matches = match_rules(astro, country=country)
        precip = precip_series[i]
        rows.append(
            {
                "date": day,
                "precipitation_mm": precip,
                "rain_event": 1 if precip is not None and precip >= rain_threshold_mm else 0,
                "humidity": daily["relative_humidity_2m_mean"][i],
                "pressure": daily["pressure_msl_mean"][i],
                "wind": daily["wind_speed_10m_max"][i],
                "temp": daily["temperature_2m_mean"][i],
                "cloud": (daily.get("cloud_cover_mean") or [None] * len(daily["time"]))[i],
                "precip_lag1": precip_series[i - 1] if i >= 1 else None,
                "precip_lag2": precip_series[i - 2] if i >= 2 else None,
                "precip_lag3": precip_series[i - 3] if i >= 3 else None,
                "month_sin": np.sin(2 * np.pi * stamp.month / 12),
                "month_cos": np.cos(2 * np.pi * stamp.month / 12),
                "rule_match_count": len(matches),
                **{key: astro[key] for key in ASTRO_FEATURES if key != "rule_match_count"},
            }
        )
    frame = pd.DataFrame(rows)
    required = [
        "precipitation_mm",
        "humidity",
        "pressure",
        "wind",
        "temp",
        "precip_lag1",
        "precip_lag2",
        "precip_lag3",
    ]
    frame = frame.dropna(subset=required).reset_index(drop=True)
    if frame["cloud"].isna().all():
        frame["cloud"] = 0.0
    else:
        frame["cloud"] = frame["cloud"].fillna(frame["cloud"].median())
    if len(frame) < 120:
        raise ValueError("Need at least 120 complete daily rows after lag construction")
    return frame


def chronological_split(frame: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    n = len(frame)
    train_end = int(n * 0.70)
    valid_end = int(n * 0.85)
    train = frame.iloc[:train_end]
    valid = frame.iloc[train_end:valid_end]
    test = frame.iloc[valid_end:]
    if train["date"].max() >= test["date"].min():
        raise RuntimeError("Chronological split leaked future dates into training")
    return train, valid, test


def _fit_classifier(train: pd.DataFrame, features: list[str]) -> tuple[StandardScaler, LogisticRegression]:
    scaler = StandardScaler()
    x_train = scaler.fit_transform(train[features])
    model = LogisticRegression(max_iter=400, C=0.5, class_weight="balanced")
    model.fit(x_train, train["rain_event"])
    return scaler, model


def _predict_proba(scaler: StandardScaler, model: LogisticRegression, frame: pd.DataFrame, features: list[str]) -> np.ndarray:
    return model.predict_proba(scaler.transform(frame[features]))[:, 1]


def _climatology_probs(train: pd.DataFrame, target: pd.DataFrame) -> np.ndarray:
    monthly = train.groupby(train["date"].str.slice(5, 7))["rain_event"].mean()
    fallback = float(train["rain_event"].mean())
    return target["date"].str.slice(5, 7).map(lambda m: float(monthly.get(m, fallback))).to_numpy()


def _evaluate_classifier(probs: np.ndarray, outcomes: np.ndarray) -> dict[str, float]:
    preds = (probs >= 0.5).astype(int)
    tp = int(((preds == 1) & (outcomes == 1)).sum())
    fp = int(((preds == 1) & (outcomes == 0)).sum())
    fn = int(((preds == 0) & (outcomes == 1)).sum())
    tn = int(((preds == 0) & (outcomes == 0)).sum())
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {
        "brier_score": round(float(brier_score(probs.tolist(), outcomes.astype(int).tolist())), 4),
        "accuracy": round(float((preds == outcomes).mean()), 4),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "true_positives": tp,
        "false_positives": fp,
        "false_negatives": fn,
        "true_negatives": tn,
    }


def _fit_regressor(train: pd.DataFrame, features: list[str]) -> tuple[StandardScaler, Ridge]:
    scaler = StandardScaler()
    model = Ridge(alpha=1.0)
    model.fit(scaler.fit_transform(train[features]), train["precipitation_mm"])
    return scaler, model


def _evaluate_regressor(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    return {
        "mae": round(float(mean_absolute_error(y_true, y_pred)), 4),
        "rmse": round(float(np.sqrt(mean_squared_error(y_true, y_pred))), 4),
    }


def _permutation_delta(
    train: pd.DataFrame,
    test: pd.DataFrame,
    weather_brier: float,
    n_perm: int = 40,
    seed: int = 7,
) -> dict[str, Any]:
    rng = np.random.default_rng(seed)
    deltas = []
    combined = WEATHER_FEATURES + ASTRO_FEATURES
    for _ in range(n_perm):
        shuffled = train.copy()
        for column in ASTRO_FEATURES:
            shuffled[column] = rng.permutation(shuffled[column].to_numpy())
        scaler, model = _fit_classifier(shuffled, combined)
        probs = _predict_proba(scaler, model, test, combined)
        perm_brier = brier_score(probs.tolist(), test["rain_event"].astype(int).tolist())
        deltas.append(weather_brier - perm_brier)
    observed_note = "Positive delta means the combined model beat weather-only on Brier score."
    return {
        "n_permutations": n_perm,
        "mean_permuted_delta": round(float(np.mean(deltas)), 4),
        "note": observed_note,
    }


def run_experiment(request: dict[str, Any]) -> dict[str, Any]:
    location = request["location"]
    start_date = request["start_date"]
    end_date = request["end_date"]
    rain_threshold = float(request.get("rain_threshold_mm", DEFAULT_RAIN_THRESHOLD_MM))
    ayanamsha = request.get("ayanamsha", DEFAULT_AYANAMSHA)
    frame = build_research_frame(
        latitude=location["latitude"],
        longitude=location["longitude"],
        start_date=start_date,
        end_date=end_date,
        timezone_name=location.get("timezone", "UTC"),
        country=location.get("country"),
        rain_threshold_mm=rain_threshold,
        ayanamsha=ayanamsha,
    )
    train, valid, test = chronological_split(frame)

    clim_probs = _climatology_probs(train, test)
    weather_scaler, weather_model = _fit_classifier(train, WEATHER_FEATURES)
    astro_scaler, astro_model = _fit_classifier(train, ASTRO_FEATURES)
    combined_features = WEATHER_FEATURES + ASTRO_FEATURES
    combined_scaler, combined_model = _fit_classifier(train, combined_features)

    weather_probs = _predict_proba(weather_scaler, weather_model, test, WEATHER_FEATURES)
    astro_probs = _predict_proba(astro_scaler, astro_model, test, ASTRO_FEATURES)
    combined_probs = _predict_proba(combined_scaler, combined_model, test, combined_features)
    outcomes = test["rain_event"].to_numpy()

    experiments = {
        "A_climatology": _evaluate_classifier(clim_probs, outcomes),
        "B_weather_only": _evaluate_classifier(weather_probs, outcomes),
        "C_astro_only": _evaluate_classifier(astro_probs, outcomes),
        "D_combined": _evaluate_classifier(combined_probs, outcomes),
    }

    rain_clim = float(train["precipitation_mm"].mean())
    weather_reg_scaler, weather_reg = _fit_regressor(train, WEATHER_FEATURES)
    astro_reg_scaler, astro_reg = _fit_regressor(train, ASTRO_FEATURES)
    combined_reg_scaler, combined_reg = _fit_regressor(train, combined_features)
    y_test = test["precipitation_mm"].to_numpy()
    regression = {
        "A_climatology": _evaluate_regressor(y_test, np.full_like(y_test, rain_clim, dtype=float)),
        "B_weather_only": _evaluate_regressor(
            y_test, weather_reg.predict(weather_reg_scaler.transform(test[WEATHER_FEATURES]))
        ),
        "C_astro_only": _evaluate_regressor(
            y_test, astro_reg.predict(astro_reg_scaler.transform(test[ASTRO_FEATURES]))
        ),
        "D_combined": _evaluate_regressor(
            y_test, combined_reg.predict(combined_reg_scaler.transform(test[combined_features]))
        ),
    }

    brier_b = experiments["B_weather_only"]["brier_score"]
    brier_d = experiments["D_combined"]["brier_score"]
    incremental = round(brier_b - brier_d, 4)
    improved = incremental > 0.005
    conclusion = (
        "On this chronological holdout, adding astro variables improved the Brier score relative to the weather-only model. "
        "This is an experimental finding for this location and period, not a proven meteorological mechanism."
        if improved
        else
        "On this chronological holdout, astro variables did not produce a meaningful Brier-score improvement over the weather-only model. "
        "The platform records that result rather than treating traditional rules as confirmed."
    )

    monthly = (
        frame.groupby(frame["date"].str.slice(0, 7))
        .agg(precipitation_mm=("precipitation_mm", "sum"), rain_days=("rain_event", "sum"))
        .reset_index()
        .rename(columns={"date": "month"})
    )
    correlations = []
    for feature in ASTRO_FEATURES:
        corr = float(frame[feature].corr(frame["precipitation_mm"]))
        correlations.append({"feature": feature, "pearson_with_precipitation": None if np.isnan(corr) else round(corr, 4)})

    experiment_id = f"exp_{uuid4().hex[:10]}"
    result = {
        "experiment_id": experiment_id,
        "issued_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "hypothesis": request.get(
            "hypothesis",
            "Do selected astronomical and traditional-rule variables add predictive information beyond weather-only baselines?",
        ),
        "location": location,
        "period": {"start_date": start_date, "end_date": end_date},
        "target": {
            "event": "rain_day",
            "threshold_mm": rain_threshold,
            "definition_locked_before_training": True,
        },
        "split": {
            "method": "chronological",
            "train_rows": int(len(train)),
            "validation_rows": int(len(valid)),
            "test_rows": int(len(test)),
            "train_end": train["date"].max(),
            "test_start": test["date"].min(),
        },
        "classification": experiments,
        "regression": regression,
        "critical_comparison": {
            "models": ["B_weather_only", "D_combined"],
            "brier_improvement_of_D_over_B": incremental,
            "astro_added_value": improved,
            "threshold_used": 0.005,
        },
        "permutation": _permutation_delta(train, test, brier_b),
        "correlations": correlations,
        "monthly_rainfall": monthly.to_dict(orient="records"),
        "sample_test_predictions": [
            {
                "date": row.date,
                "observed_rain_event": int(row.rain_event),
                "observed_precipitation_mm": float(row.precipitation_mm),
                "weather_probability": round(float(weather_probs[i]), 4),
                "astro_probability": round(float(astro_probs[i]), 4),
                "combined_probability": round(float(combined_probs[i]), 4),
            }
            for i, row in enumerate(test.itertuples(index=False))
        ][:45],
        "sources": [
            fetch_historical(
                location["latitude"],
                location["longitude"],
                start_date,
                end_date,
                location.get("timezone", "UTC"),
            )["source"],
            "Swiss Ephemeris planetary calculations",
            "Configurable Vedic rule registry",
        ],
        "conclusion": conclusion,
        "guardrails": [
            "Training never includes future observations.",
            "Astro-only results are experimental.",
            "Official warnings are independent of this experiment.",
        ],
        "model_version": "research-0.1.0",
    }
    save_experiment(experiment_id, request, result)
    audit("research.run", experiment_id)
    return result


def weather_source_note() -> str:
    return "Open-Meteo historical archive (ERA5 / ECMWF IFS)"


def default_research_request(location: dict[str, Any]) -> dict[str, Any]:
    end = datetime.now(timezone.utc).date() - timedelta(days=7)
    start = end - timedelta(days=365 * 4)
    return {
        "location": location,
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "rain_threshold_mm": DEFAULT_RAIN_THRESHOLD_MM,
        "ayanamsha": DEFAULT_AYANAMSHA,
        "hypothesis": (
            f"Do astronomical variables add predictive information for rain days at {location['name']} "
            "beyond a weather-only baseline?"
        ),
    }
