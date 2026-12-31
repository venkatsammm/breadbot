"""Tropical cyclone records from GDACS and NOAA NHC."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

from app.config import HTTP_TIMEOUT_SECONDS, USER_AGENT
from app.db import cache_get, cache_set

GDACS_SEARCH = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH"
NHC_CURRENT = "https://www.nhc.noaa.gov/CurrentStorms.json"


def _client() -> httpx.Client:
    return httpx.Client(timeout=HTTP_TIMEOUT_SECONDS, headers={"User-Agent": USER_AGENT}, follow_redirects=True)


def _source() -> dict[str, Any]:
    return {
        "provider": "GDACS / JTWC / NOAA NHC",
        "dataset": "tropical-cyclone-events",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "license_note": "Use subject to the provider's published terms.",
    }


def _normalize_event(feature: dict[str, Any]) -> dict[str, Any]:
    props = feature.get("properties") or {}
    coords = (feature.get("geometry") or {}).get("coordinates") or [None, None]
    severity = props.get("severitydata") or {}
    return {
        "id": str(props.get("eventid")),
        "episode_id": props.get("episodeid"),
        "name": props.get("eventname") or props.get("name"),
        "title": props.get("name"),
        "basin_hint": props.get("country"),
        "alert_level": props.get("alertlevel"),
        "is_current": str(props.get("iscurrent", "")).lower() == "true",
        "source_agency": props.get("source"),
        "from_date": props.get("fromdate"),
        "to_date": props.get("todate"),
        "modified_at": props.get("datemodified"),
        "latitude": coords[1] if len(coords) > 1 else None,
        "longitude": coords[0] if coords else None,
        "max_wind_kmh": severity.get("severity"),
        "severity_text": severity.get("severitytext"),
        "report_url": (props.get("url") or {}).get("report"),
        "geometry_url": (props.get("url") or {}).get("geometry"),
        "disclaimer": "Official cyclone tracks and warnings come from meteorological agencies. This record is not an independent warning.",
    }


def search_cyclones(days: int = 120, current_only: bool = False) -> dict[str, Any]:
    cache_key = f"cyclones:{days}:{current_only}"
    cached = cache_get(cache_key)
    if cached:
        return cached
    end = datetime.now(timezone.utc).date()
    start = end - timedelta(days=days)
    params = {
        "eventlist": "TC",
        "fromdate": start.isoformat(),
        "todate": end.isoformat(),
        "alertlevel": "green;orange;red",
    }
    events: list[dict[str, Any]] = []
    errors: list[str] = []
    try:
        with _client() as client:
            response = client.get(GDACS_SEARCH, params=params)
            response.raise_for_status()
            payload = response.json()
        events = [_normalize_event(feature) for feature in payload.get("features", [])]
    except Exception as exc:
        errors.append(f"GDACS: {exc}")

    nhc_storms: list[dict[str, Any]] = []
    try:
        with _client() as client:
            response = client.get(NHC_CURRENT)
            response.raise_for_status()
            nhc_storms = response.json().get("activeStorms", [])
    except Exception as exc:
        errors.append(f"NHC: {exc}")

    if current_only:
        events = [item for item in events if item["is_current"]]

    result = {
        "active": [item for item in events if item["is_current"]],
        "events": events,
        "nhc_active": nhc_storms,
        "source": _source(),
        "errors": errors,
        "disclaimer": "Cyclone tracks and emergency guidance must follow official meteorological agencies.",
    }
    cache_set(cache_key, result)
    return result


def cyclone_detail(event_id: str) -> dict[str, Any]:
    catalog = search_cyclones(days=400, current_only=False)
    match = next((item for item in catalog["events"] if item["id"] == str(event_id)), None)
    if not match:
        raise KeyError(event_id)
    track = cyclone_track(event_id, match.get("episode_id"))
    return {**match, "track": track["points"], "source": catalog["source"]}


def cyclone_track(event_id: str, episode_id: int | None = None) -> dict[str, Any]:
    cache_key = f"cyclone-track:{event_id}:{episode_id}"
    cached = cache_get(cache_key)
    if cached:
        return cached
    if episode_id is None:
        detail = cyclone_detail(event_id)
        episode_id = detail.get("episode_id")
    url = "https://www.gdacs.org/gdacsapi/api/polygons/getgeometry"
    payload: dict[str, Any] = {"features": []}
    error = None
    try:
        with _client() as client:
            response = client.get(url, params={"eventtype": "TC", "eventid": event_id, "episodeid": episode_id})
            response.raise_for_status()
            payload = response.json()
    except Exception as exc:
        error = str(exc)
    points = []
    for feature in payload.get("features", []):
        props = feature.get("properties") or {}
        geometry = feature.get("geometry") or {}
        if geometry.get("type") != "Point":
            continue
        coords = geometry.get("coordinates") or []
        if len(coords) < 2:
            continue
        points.append(
            {
                "timestamp": props.get("polygondate") or props.get("todate"),
                "longitude": coords[0],
                "latitude": coords[1],
                "label": props.get("polygonlabel"),
                "alert_level": props.get("alertlevel"),
            }
        )
    points.sort(key=lambda item: item.get("timestamp") or "")
    result = {
        "event_id": str(event_id),
        "episode_id": episode_id,
        "points": points,
        "source": _source(),
        "error": error,
        "note": "Track points come from GDACS geometry. This platform does not issue an independent forecast track.",
    }
    cache_set(cache_key, result)
    return result


def regional_activity(country: str | None = None) -> dict[str, Any]:
    catalog = search_cyclones(days=365, current_only=False)
    events = catalog["events"]
    if country:
        events = [item for item in events if country.lower() in (item.get("basin_hint") or "").lower()]
    return {
        "country": country,
        "count": len(events),
        "events": events,
        "source": catalog["source"],
    }
