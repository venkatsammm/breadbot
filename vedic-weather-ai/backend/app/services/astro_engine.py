"""Deterministic Swiss Ephemeris calculations.

Raw astronomical positions are stored separately from Vedic classifications so
interpretive systems can be swapped without recalculating the sky.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Any

import swisseph as swe

from app.config import DEFAULT_AYANAMSHA, DEFAULT_CONJUNCTION_ORB_DEG, EPHE_DIR
from app.services.mathutil import angular_separation, normalize_deg

AYANAMSHA_MODES = {
    "lahiri": swe.SIDM_LAHIRI,
    "raman": swe.SIDM_RAMAN,
    "krishnamurti": swe.SIDM_KRISHNAMURTI,
    "yukteshwar": swe.SIDM_YUKTESHWAR,
    "fagan_bradley": swe.SIDM_FAGAN_BRADLEY,
}

GRAHAS: list[tuple[str, int]] = [
    ("Sun", swe.SUN),
    ("Moon", swe.MOON),
    ("Mars", swe.MARS),
    ("Mercury", swe.MERCURY),
    ("Jupiter", swe.JUPITER),
    ("Venus", swe.VENUS),
    ("Saturn", swe.SATURN),
    ("Rahu", swe.TRUE_NODE),
]

SIGNS = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]

TRADITIONAL_ASPECTS = {
    "Sun": [7],
    "Moon": [7],
    "Mercury": [7],
    "Venus": [7],
    "Mars": [4, 7, 8],
    "Jupiter": [5, 7, 9],
    "Saturn": [3, 7, 10],
    "Rahu": [5, 7, 9],
    "Ketu": [5, 7, 9],
}


def _ensure_ephe() -> None:
    swe.set_ephe_path(str(EPHE_DIR))


def parse_utc(value: str | datetime) -> datetime:
    if isinstance(value, datetime):
        dt = value
    else:
        text = value.strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(text)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def julian_day(dt: datetime) -> float:
    utc = parse_utc(dt)
    hour = utc.hour + utc.minute / 60.0 + utc.second / 3600.0 + utc.microsecond / 3.6e9
    return swe.julday(utc.year, utc.month, utc.day, hour)


def _flags(topocentric: bool) -> int:
    flags = swe.FLG_SWIEPH | swe.FLG_SPEED
    if topocentric:
        flags |= swe.FLG_TOPOCTR
    return flags


def ayanamsha_degrees(jd: float, ayanamsha: str) -> float:
    if ayanamsha == "tropical":
        return 0.0
    mode = AYANAMSHA_MODES.get(ayanamsha)
    if mode is None:
        raise ValueError(f"Unsupported ayanamsha: {ayanamsha}")
    swe.set_sid_mode(mode)
    return float(swe.get_ayanamsa_ut(jd))


def _calc_body(jd: float, body: int, flags: int) -> tuple[float, float, float, float]:
    values, retflag = swe.calc_ut(jd, body, flags)
    if retflag < 0:
        raise RuntimeError(f"Swiss Ephemeris failed for body {body}: {retflag}")
    return float(values[0]), float(values[1]), float(values[2]), float(values[3])


def _equatorial(jd: float, body: int, flags: int) -> tuple[float, float]:
    values, retflag = swe.calc_ut(jd, body, flags | swe.FLG_EQUATORIAL)
    if retflag < 0:
        raise RuntimeError(f"Swiss Ephemeris equatorial failed for body {body}")
    return float(values[0]), float(values[1])


def sign_name(longitude: float) -> str:
    return SIGNS[int(normalize_deg(longitude) // 30)]


def motion_status(speed: float, stationary_threshold: float = 0.02) -> str:
    if abs(speed) < stationary_threshold:
        return "stationary"
    return "retrograde" if speed < 0 else "direct"


def calculate_positions(
    dt: datetime | str,
    latitude: float | None = None,
    longitude: float | None = None,
    ayanamsha: str = DEFAULT_AYANAMSHA,
    zodiac: str = "sidereal",
    topocentric: bool = False,
) -> dict[str, Any]:
    _ensure_ephe()
    utc = parse_utc(dt)
    jd = julian_day(utc)
    if topocentric:
        if latitude is None or longitude is None:
            raise ValueError("Topocentric calculations require latitude and longitude")
        swe.set_topo(longitude, latitude, 0)

    flags = _flags(topocentric)
    ayan = ayanamsha_degrees(jd, "tropical" if zodiac == "tropical" else ayanamsha)
    bodies: list[dict[str, Any]] = []

    for name, body_id in GRAHAS:
        lon, lat, dist, speed = _calc_body(jd, body_id, flags)
        ra, dec = _equatorial(jd, body_id, flags)
        tropical = normalize_deg(lon)
        sidereal = normalize_deg(tropical - ayanamsha_degrees(jd, ayanamsha if ayanamsha != "tropical" else DEFAULT_AYANAMSHA))
        display = tropical if zodiac == "tropical" else sidereal
        bodies.append(
            {
                "graha": name,
                "tropical_longitude": round(tropical, 6),
                "sidereal_longitude": round(sidereal, 6),
                "longitude": round(display, 6),
                "latitude": round(lat, 6),
                "distance_au": round(dist, 8),
                "speed_deg_per_day": round(speed, 6),
                "declination": round(dec, 6),
                "right_ascension": round(ra, 6),
                "sign": sign_name(display),
                "motion": motion_status(speed if name != "Rahu" else speed),
            }
        )

    rahu = next(item for item in bodies if item["graha"] == "Rahu")
    ketu_tropical = normalize_deg(rahu["tropical_longitude"] + 180.0)
    ketu_sidereal = normalize_deg(rahu["sidereal_longitude"] + 180.0)
    ketu_display = ketu_tropical if zodiac == "tropical" else ketu_sidereal
    bodies.append(
        {
            "graha": "Ketu",
            "tropical_longitude": round(ketu_tropical, 6),
            "sidereal_longitude": round(ketu_sidereal, 6),
            "longitude": round(ketu_display, 6),
            "latitude": 0.0,
            "distance_au": rahu["distance_au"],
            "speed_deg_per_day": rahu["speed_deg_per_day"],
            "declination": None,
            "right_ascension": None,
            "sign": sign_name(ketu_display),
            "motion": rahu["motion"],
        }
    )

    return {
        "timestamp_utc": utc.isoformat().replace("+00:00", "Z"),
        "julian_day": jd,
        "zodiac": zodiac,
        "ayanamsha": None if zodiac == "tropical" else ayanamsha,
        "ayanamsha_degrees": round(ayan, 6),
        "frame": "topocentric" if topocentric else "geocentric",
        "observer": None
        if latitude is None or longitude is None
        else {"latitude": latitude, "longitude": longitude},
        "engine": {
            "name": "Swiss Ephemeris",
            "version": swe.version,
            "ephemeris": "Swiss Ephemeris compressed files",
        },
        "raw_positions": bodies,
    }


def find_conjunctions(
    positions: dict[str, Any],
    orb_deg: float = DEFAULT_CONJUNCTION_ORB_DEG,
) -> list[dict[str, Any]]:
    bodies = positions["raw_positions"]
    events = []
    for i, left in enumerate(bodies):
        for right in bodies[i + 1 :]:
            if {left["graha"], right["graha"]} == {"Rahu", "Ketu"}:
                continue
            separation = angular_separation(left["longitude"], right["longitude"])
            if separation <= orb_deg:
                events.append(
                    {
                        "event_type": "conjunction",
                        "bodies": [left["graha"], right["graha"]],
                        "angular_separation_deg": round(separation, 4),
                        "orb_deg": orb_deg,
                        "zodiac": positions["zodiac"],
                    }
                )
    return events


def sign_index(longitude: float) -> int:
    return int(normalize_deg(longitude) // 30)


def traditional_aspects(positions: dict[str, Any]) -> list[dict[str, Any]]:
    bodies = {item["graha"]: item for item in positions["raw_positions"]}
    matches = []
    names = list(bodies)
    for source in names:
        source_sign = sign_index(bodies[source]["longitude"])
        for offset in TRADITIONAL_ASPECTS.get(source, [7]):
            target_sign = (source_sign + offset - 1) % 12
            for target in names:
                if target == source:
                    continue
                if sign_index(bodies[target]["longitude"]) == target_sign:
                    matches.append(
                        {
                            "source": source,
                            "target": target,
                            "aspect_house": offset,
                            "system": "sign_based_drishti",
                        }
                    )
    return matches


def lunar_phase(positions: dict[str, Any]) -> dict[str, Any]:
    bodies = {item["graha"]: item for item in positions["raw_positions"]}
    phase_angle = normalize_deg(bodies["Moon"]["tropical_longitude"] - bodies["Sun"]["tropical_longitude"])
    illumination = (1 - __import__("math").cos(__import__("math").radians(phase_angle))) / 2
    if phase_angle < 22.5 or phase_angle >= 337.5:
        name = "new_moon"
    elif phase_angle < 67.5:
        name = "waxing_crescent"
    elif phase_angle < 112.5:
        name = "first_quarter"
    elif phase_angle < 157.5:
        name = "waxing_gibbous"
    elif phase_angle < 202.5:
        name = "full_moon"
    elif phase_angle < 247.5:
        name = "waning_gibbous"
    elif phase_angle < 292.5:
        name = "last_quarter"
    else:
        name = "waning_crescent"
    return {
        "phase_angle_deg": round(phase_angle, 6),
        "phase_name": name,
        "illumination_fraction": round(illumination, 4),
        "paksha": "shukla" if phase_angle < 180 else "krishna",
    }


def calculate_transits(
    start: datetime | str,
    days: int = 14,
    graha: str = "Moon",
    ayanamsha: str = DEFAULT_AYANAMSHA,
) -> dict[str, Any]:
    start_dt = parse_utc(start)
    samples = []
    previous_sign = None
    ingresses = []
    for offset in range(days + 1):
        stamp = start_dt + timedelta(days=offset)
        positions = calculate_positions(stamp, ayanamsha=ayanamsha, zodiac="sidereal")
        body = next(item for item in positions["raw_positions"] if item["graha"] == graha)
        samples.append(
            {
                "timestamp_utc": positions["timestamp_utc"],
                "longitude": body["sidereal_longitude"],
                "sign": body["sign"],
                "motion": body["motion"],
            }
        )
        if previous_sign and body["sign"] != previous_sign:
            ingresses.append({"timestamp_utc": positions["timestamp_utc"], "from_sign": previous_sign, "to_sign": body["sign"]})
        previous_sign = body["sign"]
    return {
        "graha": graha,
        "ayanamsha": ayanamsha,
        "start_utc": start_dt.isoformat().replace("+00:00", "Z"),
        "days": days,
        "samples": samples,
        "ingresses": ingresses,
    }


@lru_cache(maxsize=1)
def engine_metadata() -> dict[str, Any]:
    _ensure_ephe()
    return {
        "engine": "Swiss Ephemeris",
        "version": swe.version,
        "supported_ayanamsha": ["tropical", *sorted(AYANAMSHA_MODES)],
        "grahas": [name for name, _ in GRAHAS] + ["Ketu"],
        "notes": [
            "Raw tropical positions are stored independently of sidereal conversion.",
            "Ketu is derived as the lunar node opposite Rahu.",
            "JPL Horizons is the independent validation reference for solar and lunar longitude.",
        ],
    }
