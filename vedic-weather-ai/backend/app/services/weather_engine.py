"""Meteorological observations and forecasts from identifiable public sources."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

import httpx

from app.config import (
    HTTP_TIMEOUT_SECONDS,
    METNO_FORECAST,
    NASA_POWER_DAILY,
    NHC_CURRENT_STORMS,
    NOAA_ACTIVE_ALERTS,
    OPEN_METEO_ARCHIVE,
    OPEN_METEO_FORECAST,
    OPEN_METEO_HISTORICAL_FORECAST,
    USER_AGENT,
)
from app.db import cache_get, cache_set

DAILY_VARS = [
    "weather_code",
    "temperature_2m_max",
    "temperature_2m_min",
    "temperature_2m_mean",
    "precipitation_sum",
    "rain_sum",
    "precipitation_hours",
    "wind_speed_10m_max",
    "wind_direction_10m_dominant",
    "relative_humidity_2m_mean",
    "pressure_msl_mean",
    "cloud_cover_mean",
]
HOURLY_VARS = [
    "temperature_2m",
    "relative_humidity_2m",
    "dew_point_2m",
    "precipitation",
    "pressure_msl",
    "cloud_cover",
    "wind_speed_10m",
    "wind_direction_10m",
]
CURRENT_VARS = [
    "temperature_2m",
    "relative_humidity_2m",
    "precipitation",
    "rain",
    "pressure_msl",
    "cloud_cover",
    "wind_speed_10m",
    "wind_direction_10m",
    "weather_code",
]


class WeatherSourceError(RuntimeError):
    pass


def _client() -> httpx.Client:
    return httpx.Client(timeout=HTTP_TIMEOUT_SECONDS, headers={"User-Agent": USER_AGENT})


def _source_block(provider: str, dataset: str, extra: dict[str, Any] | None = None) -> dict[str, Any]:
    payload = {
        "provider": provider,
        "dataset": dataset,
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "license_note": "Use subject to the provider's published terms.",
    }
    if extra:
        payload.update(extra)
    return payload


def _get_json(url: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
    with _client() as client:
        response = client.get(url, params=params)
        if response.status_code >= 400:
            raise WeatherSourceError(f"{url} returned {response.status_code}: {response.text[:240]}")
        return response.json()


def _open_meteo_forecast(latitude: float, longitude: float, timezone_name: str) -> dict[str, Any]:
    data = _get_json(
        OPEN_METEO_FORECAST,
        {
            "latitude": latitude,
            "longitude": longitude,
            "current": ",".join(CURRENT_VARS),
            "hourly": ",".join(HOURLY_VARS),
            "daily": ",".join(DAILY_VARS),
            "forecast_days": 7,
            "timezone": timezone_name,
        },
    )
    return {
        "location": {"latitude": latitude, "longitude": longitude, "timezone": timezone_name},
        "current": data.get("current"),
        "current_units": data.get("current_units"),
        "hourly": data.get("hourly"),
        "hourly_units": data.get("hourly_units"),
        "daily": data.get("daily"),
        "daily_units": data.get("daily_units"),
        "source": _source_block(
            "Open-Meteo",
            "forecast",
            {"model_note": "Open-Meteo blends national weather-service models."},
        ),
        "disclaimer": "Operational forecast values come from meteorological models, not astrological rules.",
    }


def _metno_forecast(latitude: float, longitude: float, timezone_name: str) -> dict[str, Any]:
    data = _get_json(METNO_FORECAST, {"lat": round(latitude, 4), "lon": round(longitude, 4)})
    series = data["properties"]["timeseries"]
    first = series[0]["data"]["instant"]["details"]
    precip = (
        series[0]["data"].get("next_1_hours", {}).get("details", {}).get("precipitation_amount", 0.0)
    )
    hourly = {
        "time": [],
        "temperature_2m": [],
        "relative_humidity_2m": [],
        "dew_point_2m": [],
        "precipitation": [],
        "pressure_msl": [],
        "cloud_cover": [],
        "wind_speed_10m": [],
        "wind_direction_10m": [],
    }
    daily_map: dict[str, dict[str, list[float]]] = {}
    for point in series:
        details = point["data"]["instant"]["details"]
        stamp = point["time"]
        hourly["time"].append(stamp)
        hourly["temperature_2m"].append(details.get("air_temperature"))
        hourly["relative_humidity_2m"].append(details.get("relative_humidity"))
        hourly["dew_point_2m"].append(None)
        hourly["precipitation"].append(
            point["data"].get("next_1_hours", {}).get("details", {}).get("precipitation_amount")
        )
        hourly["pressure_msl"].append(details.get("air_pressure_at_sea_level"))
        hourly["cloud_cover"].append(details.get("cloud_area_fraction"))
        wind_ms = details.get("wind_speed")
        hourly["wind_speed_10m"].append(None if wind_ms is None else round(wind_ms * 3.6, 2))
        hourly["wind_direction_10m"].append(details.get("wind_from_direction"))
        day = stamp[:10]
        bucket = daily_map.setdefault(
            day,
            {"temp": [], "precip": [], "humidity": [], "pressure": [], "wind": [], "cloud": []},
        )
        if details.get("air_temperature") is not None:
            bucket["temp"].append(details["air_temperature"])
        precip_hour = point["data"].get("next_1_hours", {}).get("details", {}).get("precipitation_amount")
        if precip_hour is not None:
            bucket["precip"].append(precip_hour)
        if details.get("relative_humidity") is not None:
            bucket["humidity"].append(details["relative_humidity"])
        if details.get("air_pressure_at_sea_level") is not None:
            bucket["pressure"].append(details["air_pressure_at_sea_level"])
        if wind_ms is not None:
            bucket["wind"].append(wind_ms * 3.6)
        if details.get("cloud_area_fraction") is not None:
            bucket["cloud"].append(details["cloud_area_fraction"])

    days = sorted(daily_map)[:7]
    daily = {
        "time": days,
        "temperature_2m_max": [max(daily_map[d]["temp"]) if daily_map[d]["temp"] else None for d in days],
        "temperature_2m_min": [min(daily_map[d]["temp"]) if daily_map[d]["temp"] else None for d in days],
        "temperature_2m_mean": [
            round(sum(daily_map[d]["temp"]) / len(daily_map[d]["temp"]), 2) if daily_map[d]["temp"] else None
            for d in days
        ],
        "precipitation_sum": [round(sum(daily_map[d]["precip"]), 2) if daily_map[d]["precip"] else 0.0 for d in days],
        "relative_humidity_2m_mean": [
            round(sum(daily_map[d]["humidity"]) / len(daily_map[d]["humidity"]), 1) if daily_map[d]["humidity"] else None
            for d in days
        ],
        "pressure_msl_mean": [
            round(sum(daily_map[d]["pressure"]) / len(daily_map[d]["pressure"]), 1) if daily_map[d]["pressure"] else None
            for d in days
        ],
        "wind_speed_10m_max": [round(max(daily_map[d]["wind"]), 1) if daily_map[d]["wind"] else None for d in days],
        "cloud_cover_mean": [
            round(sum(daily_map[d]["cloud"]) / len(daily_map[d]["cloud"]), 1) if daily_map[d]["cloud"] else None
            for d in days
        ],
    }
    wind_ms = first.get("wind_speed")
    return {
        "location": {"latitude": latitude, "longitude": longitude, "timezone": timezone_name},
        "current": {
            "time": series[0]["time"],
            "temperature_2m": first.get("air_temperature"),
            "relative_humidity_2m": first.get("relative_humidity"),
            "precipitation": precip,
            "rain": precip,
            "pressure_msl": first.get("air_pressure_at_sea_level"),
            "cloud_cover": first.get("cloud_area_fraction"),
            "wind_speed_10m": None if wind_ms is None else round(wind_ms * 3.6, 2),
            "wind_direction_10m": first.get("wind_from_direction"),
            "weather_code": series[0]["data"].get("next_1_hours", {}).get("summary", {}).get("symbol_code"),
        },
        "current_units": {
            "temperature_2m": "°C",
            "relative_humidity_2m": "%",
            "precipitation": "mm",
            "pressure_msl": "hPa",
            "wind_speed_10m": "km/h",
            "cloud_cover": "%",
        },
        "hourly": hourly,
        "hourly_units": {"temperature_2m": "°C", "precipitation": "mm", "wind_speed_10m": "km/h"},
        "daily": daily,
        "daily_units": {"precipitation_sum": "mm", "temperature_2m_mean": "°C", "wind_speed_10m_max": "km/h"},
        "source": _source_block(
            "MET Norway",
            "locationforecast-2.0",
            {"updated_at": data["properties"]["meta"].get("updated_at")},
        ),
        "disclaimer": "Operational forecast values come from meteorological models, not astrological rules.",
        "fallback_reason": "Primary Open-Meteo forecast feed was unavailable.",
    }


def fetch_current(latitude: float, longitude: float, timezone_name: str = "UTC") -> dict[str, Any]:
    cache_key = f"forecast:{latitude:.4f}:{longitude:.4f}:{timezone_name}"
    cached = cache_get(cache_key)
    if cached:
        return cached
    errors = []
    for loader in (_open_meteo_forecast, _metno_forecast):
        try:
            payload = loader(latitude, longitude, timezone_name)
            cache_set(cache_key, payload)
            return payload
        except Exception as exc:
            errors.append(str(exc))
    raise WeatherSourceError(" ; ".join(errors))


def _normalize_open_meteo_history(
    data: dict[str, Any],
    latitude: float,
    longitude: float,
    start_date: str,
    end_date: str,
    timezone_name: str,
    dataset: str,
) -> dict[str, Any]:
    return {
        "location": {"latitude": latitude, "longitude": longitude, "timezone": timezone_name},
        "start_date": start_date,
        "end_date": end_date,
        "daily": data.get("daily"),
        "daily_units": data.get("daily_units"),
        "source": _source_block("Open-Meteo", dataset, {"reanalysis": "ERA5 / ECMWF IFS via Open-Meteo"}),
    }


def _nasa_power_history(
    latitude: float,
    longitude: float,
    start_date: str,
    end_date: str,
    timezone_name: str,
) -> dict[str, Any]:
    data = _get_json(
        NASA_POWER_DAILY,
        {
            "parameters": "PRECTOTCORR,T2M,T2M_MAX,T2M_MIN,RH2M,PS,WS10M,WD10M",
            "community": "AG",
            "longitude": longitude,
            "latitude": latitude,
            "start": start_date.replace("-", ""),
            "end": end_date.replace("-", ""),
            "format": "JSON",
        },
    )
    params = data["properties"]["parameter"]
    fill = data.get("header", {}).get("fill_value", -999)
    days = sorted(params["PRECTOTCORR"])

    def clean(series: dict[str, float], key: str, scale: float = 1.0) -> float | None:
        value = series.get(key)
        if value is None or value == fill:
            return None
        return round(float(value) * scale, 3)

    daily = {
        "time": [f"{day[:4]}-{day[4:6]}-{day[6:]}" for day in days],
        "precipitation_sum": [clean(params["PRECTOTCORR"], day) for day in days],
        "temperature_2m_mean": [clean(params["T2M"], day) for day in days],
        "temperature_2m_max": [clean(params["T2M_MAX"], day) for day in days],
        "temperature_2m_min": [clean(params["T2M_MIN"], day) for day in days],
        "relative_humidity_2m_mean": [clean(params["RH2M"], day) for day in days],
        "pressure_msl_mean": [clean(params["PS"], day, 10.0) for day in days],
        "wind_speed_10m_max": [clean(params["WS10M"], day, 3.6) for day in days],
        "wind_direction_10m_dominant": [clean(params["WD10M"], day) for day in days],
        "cloud_cover_mean": [None for _ in days],
    }
    return {
        "location": {"latitude": latitude, "longitude": longitude, "timezone": timezone_name},
        "start_date": start_date,
        "end_date": end_date,
        "daily": daily,
        "daily_units": {
            "precipitation_sum": "mm",
            "temperature_2m_mean": "°C",
            "pressure_msl_mean": "hPa",
            "wind_speed_10m_max": "km/h",
        },
        "source": _source_block(
            "NASA POWER",
            "daily-point",
            {"note": "Surface pressure converted from kPa to hPa; wind converted from m/s to km/h."},
        ),
        "fallback_reason": "Open-Meteo historical feeds were unavailable.",
    }


def fetch_historical(
    latitude: float,
    longitude: float,
    start_date: str,
    end_date: str,
    timezone_name: str = "UTC",
) -> dict[str, Any]:
    cache_key = f"archive:{latitude:.4f}:{longitude:.4f}:{start_date}:{end_date}:{timezone_name}"
    cached = cache_get(cache_key)
    if cached:
        return cached
    errors = []
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "start_date": start_date,
        "end_date": end_date,
        "daily": ",".join(DAILY_VARS),
        "timezone": timezone_name,
    }
    for url, dataset in (
        (OPEN_METEO_ARCHIVE, "historical-archive"),
        (OPEN_METEO_HISTORICAL_FORECAST, "historical-forecast"),
    ):
        try:
            payload = _normalize_open_meteo_history(
                _get_json(url, params),
                latitude,
                longitude,
                start_date,
                end_date,
                timezone_name,
                dataset,
            )
            cache_set(cache_key, payload)
            return payload
        except Exception as exc:
            errors.append(str(exc))
    try:
        payload = _nasa_power_history(latitude, longitude, start_date, end_date, timezone_name)
        cache_set(cache_key, payload)
        return payload
    except Exception as exc:
        errors.append(str(exc))
        raise WeatherSourceError(" ; ".join(errors)) from exc


def fetch_alerts(latitude: float, longitude: float, country: str | None) -> dict[str, Any]:
    country_name = (country or "").lower()
    official_links = [
        {"name": "IMD", "url": "https://mausam.imd.gov.in/"},
        {"name": "SACHET", "url": "https://sachet.ndma.gov.in/"},
        {"name": "WMO Severe Weather", "url": "https://severeweather.wmo.int/"},
    ]
    if country_name in {"united states", "usa", "us"}:
        try:
            with _client() as client:
                response = client.get(
                    NOAA_ACTIVE_ALERTS,
                    params={"point": f"{latitude},{longitude}"},
                    headers={"User-Agent": USER_AGENT, "Accept": "application/geo+json"},
                )
                response.raise_for_status()
                data = response.json()
            alerts = []
            for feature in data.get("features", []):
                props = feature.get("properties", {})
                alerts.append(
                    {
                        "source": "NOAA / NWS",
                        "event": props.get("event"),
                        "severity": props.get("severity"),
                        "headline": props.get("headline"),
                        "issue_time": props.get("sent"),
                        "expiry": props.get("expires"),
                        "area": props.get("areaDesc"),
                    }
                )
            return {
                "alerts": alerts,
                "source": _source_block("NOAA National Weather Service", "alerts-active"),
                "official_links": official_links,
                "disclaimer": "Emergency information is taken only from authorized meteorological agencies.",
            }
        except Exception as exc:
            return {
                "alerts": [],
                "source": _source_block("NOAA National Weather Service", "alerts-active"),
                "error": str(exc),
                "official_links": official_links,
                "disclaimer": "Official alert feed was unavailable. Consult the national meteorological agency.",
            }

    return {
        "alerts": [],
        "source": None,
        "official_links": official_links,
        "disclaimer": (
            "This platform does not issue emergency warnings. "
            "For India, follow IMD and SACHET. Elsewhere, follow the national meteorological agency."
        ),
        "missing_feed": True,
    }


def fetch_cyclones() -> dict[str, Any]:
    try:
        with _client() as client:
            response = client.get(NHC_CURRENT_STORMS)
            response.raise_for_status()
            data = response.json()
        storms = data.get("activeStorms", [])
        return {
            "active": storms,
            "source": _source_block("NOAA National Hurricane Center", "CurrentStorms"),
            "coverage_note": "NHC coverage is focused on Atlantic and East Pacific basins.",
            "disclaimer": "Cyclone tracks and warnings must come from official meteorological agencies.",
        }
    except Exception as exc:
        return {
            "active": [],
            "error": str(exc),
            "source": _source_block("NOAA National Hurricane Center", "CurrentStorms"),
            "disclaimer": "Official cyclone feed unavailable.",
        }


def default_historical_window(days: int = 365) -> tuple[str, str]:
    end = date.today() - timedelta(days=6)
    start = end - timedelta(days=days)
    return start.isoformat(), end.isoformat()
