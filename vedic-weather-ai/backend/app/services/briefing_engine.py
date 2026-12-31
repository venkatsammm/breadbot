"""Combined astro-meteorological briefing assembled from calculated engines."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.db import get_experiment, list_experiments
from app.services.astro_engine import calculate_positions
from app.services.locations import resolve_location
from app.services.panchanga import calculate_panchanga, daily_astro_features
from app.services.rules import match_rules
from app.services.weather_engine import fetch_alerts, fetch_current


def _fmt(value: Any, suffix: str = "") -> str:
    if value is None:
        return "unavailable"
    return f"{value}{suffix}"


def latest_validation_note() -> dict[str, Any]:
    experiments = list_experiments()
    if not experiments:
        return {
            "experiment_id": None,
            "astro_added_value": None,
            "note": "No holdout experiment is stored yet. The issued rainfall outlook stays with the meteorological forecast.",
        }
    record = get_experiment(experiments[0]["experiment_id"])
    comparison = (record or {}).get("result", {}).get("critical_comparison") or {}
    added = comparison.get("astro_added_value")
    if added:
        note = (
            "The latest holdout recorded a Brier-score improvement for the combined model. "
            "That result is experimental and does not replace the meteorological forecast."
        )
    else:
        note = (
            "The latest holdout did not show that astro variables beat the weather-only model. "
            "The issued rainfall outlook therefore stays with modern meteorology."
        )
    return {
        "experiment_id": experiments[0]["experiment_id"],
        "astro_added_value": added,
        "brier_improvement_of_D_over_B": comparison.get("brier_improvement_of_D_over_B"),
        "note": note,
    }


def compose_briefing(
    location: dict[str, Any],
    weather: dict[str, Any],
    panchanga: dict[str, Any],
    positions: dict[str, Any],
    rule_matches: list[dict[str, Any]],
    validation: dict[str, Any],
    issued_at_utc: str,
) -> dict[str, Any]:
    current = weather.get("current") or {}
    daily = weather.get("daily") or {}
    days = []
    for index, day in enumerate((daily.get("time") or [])[:7]):
        rain = (daily.get("precipitation_sum") or [None])[index] if index < len(daily.get("precipitation_sum") or []) else None
        tmax = (daily.get("temperature_2m_max") or [None])[index] if index < len(daily.get("temperature_2m_max") or []) else None
        tmin = (daily.get("temperature_2m_min") or [None])[index] if index < len(daily.get("temperature_2m_min") or []) else None
        days.append({"date": day, "rainfall_mm": rain, "temp_max_c": tmax, "temp_min_c": tmin})

    today_rain = days[0]["rainfall_mm"] if days else None
    week_rain = round(sum(float(item["rainfall_mm"] or 0) for item in days), 1) if days else None
    provider = (weather.get("source") or {}).get("provider", "unknown")

    modern_summary = (
        f"Modern meteorology for {location['name']} from {provider}: "
        f"{_fmt(current.get('temperature_2m'), ' °C')}, humidity {_fmt(current.get('relative_humidity_2m'), '%')}, "
        f"pressure {_fmt(current.get('pressure_msl'), ' hPa')}, wind {_fmt(current.get('wind_speed_10m'), ' km/h')}, "
        f"precipitation {_fmt(current.get('precipitation'), ' mm')}. "
        f"Today's forecast rainfall is {_fmt(today_rain, ' mm')}. "
        f"The next {len(days)} days total {_fmt(week_rain, ' mm')}."
    )
    astro_summary = (
        f"Vedic astronomy for {location['name']} using {panchanga.get('ayanamsha', 'lahiri')} ayanamsha: "
        f"{panchanga['vara']['name']}, {panchanga['tithi']['paksha']} {panchanga['tithi']['name']}, "
        f"{panchanga['nakshatra']['name']} pada {panchanga['nakshatra']['pada']}, "
        f"yoga {panchanga['yoga']['name']}, karana {panchanga['karana']['name']}, "
        f"lunar phase {str(panchanga['lunar_phase']['phase_name']).replace('_', ' ')}."
    )
    grahas = [
        {
            "graha": item["graha"],
            "sidereal_longitude": item["sidereal_longitude"],
            "sign": item["sign"],
            "motion": item["motion"],
        }
        for item in positions.get("raw_positions", [])
    ]
    match_text = (
        "No configured research rule matched this timestamp."
        if not rule_matches
        else "Research-rule matches: " + ", ".join(item["rule_id"] for item in rule_matches) + ". These are untested hypotheses."
    )
    combined_summary = (
        f"{modern_summary} {astro_summary} {match_text} "
        "The operational outlook follows modern meteorology. "
        "Astro values are calculated research context. "
        f"{validation['note']}"
    )
    return {
        "issued_at_utc": issued_at_utc,
        "location": location,
        "modern": {
            "summary": modern_summary,
            "current": current,
            "daily": days,
            "today_rainfall_mm": today_rain,
            "week_rainfall_mm": week_rain,
            "source": weather.get("source"),
        },
        "astro": {
            "summary": astro_summary,
            "panchanga": panchanga,
            "grahas": grahas,
            "rule_matches": rule_matches,
        },
        "combined": {
            "summary": combined_summary,
            "operational_rainfall_mm": today_rain,
            "operational_source": provider,
            "astro_used_as": "research_context",
            "validation": validation,
        },
        "disclaimer": (
            "This briefing uses calculated astronomy and identified meteorological sources. "
            "It is not an official forecast bulletin or emergency warning."
        ),
    }


def build_briefing(
    location_id: str | None = "chennai",
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict[str, Any]:
    location = resolve_location(location_id, latitude, longitude)
    issued = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    weather = fetch_current(location["latitude"], location["longitude"], location.get("timezone", "UTC"))
    panchanga = calculate_panchanga(issued, location["latitude"], location["longitude"])
    positions = calculate_positions(issued, location["latitude"], location["longitude"])
    features = daily_astro_features(issued, location["latitude"], location["longitude"])
    matches = match_rules(features, country=location.get("country"))
    briefing = compose_briefing(
        location,
        weather,
        panchanga,
        positions,
        matches,
        latest_validation_note(),
        issued,
    )
    briefing["alerts"] = fetch_alerts(location["latitude"], location["longitude"], location.get("country"))
    return briefing
