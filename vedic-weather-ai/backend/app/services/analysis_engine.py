"""Summary statistics for historical meteorological series."""

from __future__ import annotations

from typing import Any

from app.services.weather_engine import fetch_historical


def summarize_series(values: list[float | None]) -> dict[str, float | None]:
    clean = [float(value) for value in values if value is not None]
    if not clean:
        return {"count": 0, "min": None, "max": None, "mean": None, "total": None}
    return {
        "count": len(clean),
        "min": round(min(clean), 3),
        "max": round(max(clean), 3),
        "mean": round(sum(clean) / len(clean), 3),
        "total": round(sum(clean), 3),
    }


def analyze_variable(
    latitude: float,
    longitude: float,
    start_date: str,
    end_date: str,
    timezone_name: str,
    variable: str,
) -> dict[str, Any]:
    history = fetch_historical(latitude, longitude, start_date, end_date, timezone_name)
    daily = history["daily"]
    mapping = {
        "rainfall": "precipitation_sum",
        "temperature": "temperature_2m_mean",
        "wind": "wind_speed_10m_max",
        "pressure": "pressure_msl_mean",
        "humidity": "relative_humidity_2m_mean",
    }
    key = mapping[variable]
    series = daily.get(key) or []
    return {
        "variable": variable,
        "field": key,
        "start_date": start_date,
        "end_date": end_date,
        "summary": summarize_series(series),
        "series": [{"date": day, "value": series[index] if index < len(series) else None} for index, day in enumerate(daily.get("time", []))],
        "source": history["source"],
        "units": (history.get("daily_units") or {}).get(key),
    }
