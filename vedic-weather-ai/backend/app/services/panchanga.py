"""Vedic Panchanga classifications derived from stored astronomical positions."""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from typing import Any

import swisseph as swe

from app.config import DATA_DIR, DEFAULT_AYANAMSHA
from app.services.astro_engine import (
    calculate_positions,
    julian_day,
    lunar_phase,
    parse_utc,
)
from app.services.mathutil import normalize_deg

NAKSHATRAS = json.loads((DATA_DIR / "nakshatras.json").read_text())
TITHI_NAMES = [
    "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
    "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
    "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima",
    "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
    "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
    "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Amavasya",
]
YOGA_NAMES = [
    "Vishkumbha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda",
    "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva",
    "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyan",
    "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla",
    "Brahma", "Indra", "Vaidhriti",
]
KARANA_CYCLE = ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti"]
VARA_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
NAKSHATRA_SPAN = 360.0 / 27.0
PADA_SPAN = NAKSHATRA_SPAN / 4.0


def nakshatra_from_longitude(longitude: float) -> dict[str, Any]:
    lon = normalize_deg(longitude)
    index = int(lon / NAKSHATRA_SPAN)
    pada = int((lon % NAKSHATRA_SPAN) / PADA_SPAN) + 1
    return {
        "index": index + 1,
        "name": NAKSHATRAS[index],
        "pada": pada,
        "longitude": round(lon, 6),
    }


def tithi_from_phase(phase_angle: float) -> dict[str, Any]:
    angle = normalize_deg(phase_angle)
    index = int(angle / 12.0)
    return {
        "index": index + 1,
        "name": TITHI_NAMES[index],
        "paksha": "shukla" if index < 15 else "krishna",
        "elapsed_fraction": round((angle % 12.0) / 12.0, 4),
    }


def yoga_from_longitudes(sun_lon: float, moon_lon: float) -> dict[str, Any]:
    total = normalize_deg(sun_lon + moon_lon)
    index = int(total / NAKSHATRA_SPAN)
    return {"index": index + 1, "name": YOGA_NAMES[index], "longitude": round(total, 6)}


def karana_from_phase(phase_angle: float) -> dict[str, Any]:
    index = int(normalize_deg(phase_angle) / 6.0)
    if index == 0:
        name = "Kimstughna"
    elif index >= 57:
        name = ["Shakuni", "Chatushpada", "Naga"][index - 57]
    else:
        name = KARANA_CYCLE[(index - 1) % 7]
    return {"index": index + 1, "name": name}


def _sunrise_jd(jd: float, latitude: float, longitude: float) -> float | None:
    try:
        result, times = swe.rise_trans(
            jd - 0.5,
            swe.SUN,
            swe.CALC_RISE,
            (longitude, latitude, 0.0),
        )
        if result == 0:
            return float(times[0])
    except Exception:
        return None
    return None


def vara_for_location(dt: datetime, latitude: float | None, longitude: float | None) -> dict[str, Any]:
    utc = parse_utc(dt)
    if latitude is None or longitude is None:
        weekday = utc.weekday()  # Monday=0
        sunday_index = (weekday + 1) % 7
        return {
            "name": VARA_NAMES[sunday_index],
            "method": "utc_weekday",
            "note": "Sunrise-based vara requires observer coordinates.",
        }

    jd = julian_day(utc)
    sunrise = _sunrise_jd(jd, latitude, longitude)
    civil = utc
    method = "sunrise_based"
    if sunrise is None:
        method = "utc_weekday_fallback"
    elif jd < sunrise:
        civil = utc - timedelta(days=1)
    weekday = civil.weekday()
    sunday_index = (weekday + 1) % 7
    return {"name": VARA_NAMES[sunday_index], "method": method, "sunrise_julian_day": sunrise}


def calculate_panchanga(
    dt: datetime | str,
    latitude: float | None = None,
    longitude: float | None = None,
    ayanamsha: str = DEFAULT_AYANAMSHA,
) -> dict[str, Any]:
    positions = calculate_positions(
        dt,
        latitude=latitude,
        longitude=longitude,
        ayanamsha=ayanamsha,
        zodiac="sidereal",
    )
    bodies = {item["graha"]: item for item in positions["raw_positions"]}
    phase = lunar_phase(positions)
    moon_nak = nakshatra_from_longitude(bodies["Moon"]["sidereal_longitude"])
    sun_nak = nakshatra_from_longitude(bodies["Sun"]["sidereal_longitude"])
    tithi = tithi_from_phase(phase["phase_angle_deg"])
    yoga = yoga_from_longitudes(bodies["Sun"]["sidereal_longitude"], bodies["Moon"]["sidereal_longitude"])
    karana = karana_from_phase(phase["phase_angle_deg"])
    vara = vara_for_location(parse_utc(dt), latitude, longitude)
    return {
        "timestamp_utc": positions["timestamp_utc"],
        "ayanamsha": ayanamsha,
        "ayanamsha_degrees": positions["ayanamsha_degrees"],
        "tithi": tithi,
        "vara": vara,
        "nakshatra": moon_nak,
        "sun_nakshatra": sun_nak,
        "yoga": yoga,
        "karana": karana,
        "lunar_phase": phase,
        "raw_reference": {
            "sun_tropical_longitude": bodies["Sun"]["tropical_longitude"],
            "moon_tropical_longitude": bodies["Moon"]["tropical_longitude"],
            "moon_sidereal_longitude": bodies["Moon"]["sidereal_longitude"],
        },
    }


def daily_astro_features(
    dt: datetime | str,
    latitude: float | None = None,
    longitude: float | None = None,
    ayanamsha: str = DEFAULT_AYANAMSHA,
    conjunction_orb_deg: float = 8.0,
) -> dict[str, Any]:
    from app.services.astro_engine import find_conjunctions, traditional_aspects
    from app.services.mathutil import angular_separation

    positions = calculate_positions(dt, latitude, longitude, ayanamsha=ayanamsha, zodiac="sidereal")
    panchanga = calculate_panchanga(dt, latitude, longitude, ayanamsha=ayanamsha)
    bodies = {item["graha"]: item for item in positions["raw_positions"]}
    conjunctions = find_conjunctions(positions, orb_deg=conjunction_orb_deg)
    aspects = traditional_aspects(positions)
    retrogrades = [item["graha"] for item in positions["raw_positions"] if item["motion"] == "retrograde"]
    phase = panchanga["lunar_phase"]["phase_angle_deg"]
    month = parse_utc(dt).month
    return {
        "timestamp_utc": positions["timestamp_utc"],
        "moon_phase_angle": phase,
        "moon_phase_sin": __import__("math").sin(__import__("math").radians(phase)),
        "moon_phase_cos": __import__("math").cos(__import__("math").radians(phase)),
        "tithi_index": panchanga["tithi"]["index"],
        "nakshatra_index": panchanga["nakshatra"]["index"],
        "pada": panchanga["nakshatra"]["pada"],
        "yoga_index": panchanga["yoga"]["index"],
        "karana_index": panchanga["karana"]["index"],
        "moon_nakshatra": panchanga["nakshatra"]["name"],
        "lunar_phase_bucket": panchanga["lunar_phase"]["phase_name"],
        "moon_declination": bodies["Moon"]["declination"],
        "sun_declination": bodies["Sun"]["declination"],
        "jupiter_saturn_separation_deg": angular_separation(
            bodies["Jupiter"]["sidereal_longitude"], bodies["Saturn"]["sidereal_longitude"]
        ),
        "mars_saturn_separation_deg": angular_separation(
            bodies["Mars"]["sidereal_longitude"], bodies["Saturn"]["sidereal_longitude"]
        ),
        "sun_moon_separation_deg": angular_separation(
            bodies["Sun"]["tropical_longitude"], bodies["Moon"]["tropical_longitude"]
        ),
        "conjunction_count": len(conjunctions),
        "aspect_count": len(aspects),
        "retrograde_count": len(retrogrades),
        "mars_speed": bodies["Mars"]["speed_deg_per_day"],
        "mercury_retrograde": 1 if bodies["Mercury"]["motion"] == "retrograde" else 0,
        "indian_monsoon_season": 1 if month in {6, 7, 8, 9} else 0,
        "panchanga": panchanga,
        "conjunctions": conjunctions,
        "retrogrades": retrogrades,
    }
