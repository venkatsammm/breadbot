from __future__ import annotations

import json
from typing import Any

from app.config import DATA_DIR

LOCATIONS: list[dict[str, Any]] = json.loads((DATA_DIR / "locations.json").read_text())
LOCATION_INDEX = {item["id"]: item for item in LOCATIONS}


def list_locations() -> list[dict[str, Any]]:
    return LOCATIONS


def get_location(location_id: str) -> dict[str, Any]:
    if location_id not in LOCATION_INDEX:
        raise KeyError(location_id)
    return LOCATION_INDEX[location_id]


def resolve_location(
    location_id: str | None = None,
    latitude: float | None = None,
    longitude: float | None = None,
    name: str | None = None,
) -> dict[str, Any]:
    if location_id:
        return get_location(location_id)
    if latitude is None or longitude is None:
        raise ValueError("Provide location_id or latitude and longitude")
    return {
        "id": "custom",
        "name": name or "Custom location",
        "country": "Unknown",
        "region": None,
        "latitude": latitude,
        "longitude": longitude,
        "timezone": "UTC",
    }
