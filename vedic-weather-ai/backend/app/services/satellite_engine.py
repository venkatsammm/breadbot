"""NASA GIBS satellite imagery for cloud and true-color analysis."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

import httpx

from app.config import HTTP_TIMEOUT_SECONDS, USER_AGENT

GIBS_WMS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
LAYERS = {
    "true_color": "VIIRS_NOAA20_CorrectedReflectance_TrueColor",
    "modis_aqua": "MODIS_Aqua_CorrectedReflectance_TrueColor",
    "cloud_fraction": "MODIS_Aqua_Cloud_Fraction_Day",
    "infrared": "MODIS_Aqua_Brightness_Temp_Band31_Day",
}


def _client() -> httpx.Client:
    return httpx.Client(timeout=HTTP_TIMEOUT_SECONDS, headers={"User-Agent": USER_AGENT}, follow_redirects=True)


def available_layers() -> list[dict[str, str]]:
    return [
        {"id": "true_color", "label": "VIIRS NOAA-20 true color", "layer": LAYERS["true_color"]},
        {"id": "modis_aqua", "label": "MODIS Aqua true color", "layer": LAYERS["modis_aqua"]},
        {"id": "cloud_fraction", "label": "MODIS Aqua cloud fraction", "layer": LAYERS["cloud_fraction"]},
        {"id": "infrared", "label": "MODIS Aqua infrared brightness", "layer": LAYERS["infrared"]},
    ]


def _bbox(latitude: float, longitude: float, span: float = 12.0) -> str:
    west = max(-180.0, longitude - span)
    east = min(180.0, longitude + span)
    south = max(-90.0, latitude - span)
    north = min(90.0, latitude + span)
    return f"{west},{south},{east},{north}"


def fetch_image(
    latitude: float,
    longitude: float,
    layer_id: str = "true_color",
    day: str | None = None,
    span: float = 12.0,
) -> tuple[bytes, dict[str, Any]]:
    layer = LAYERS.get(layer_id, LAYERS["true_color"])
    requested = date.fromisoformat(day) if day else date.today() - timedelta(days=2)
    last_error = None
    with _client() as client:
        for offset in range(0, 10):
            stamp = (requested - timedelta(days=offset)).isoformat()
            params = {
                "SERVICE": "WMS",
                "REQUEST": "GetMap",
                "VERSION": "1.3.0",
                "LAYERS": layer,
                "CRS": "CRS:84",
                "BBOX": _bbox(latitude, longitude, span),
                "WIDTH": 768,
                "HEIGHT": 512,
                "FORMAT": "image/jpeg",
                "TIME": stamp,
            }
            try:
                response = client.get(GIBS_WMS, params=params)
                response.raise_for_status()
                content = response.content
                if len(content) > 8000:
                    meta = {
                        "provider": "NASA GIBS",
                        "layer": layer,
                        "layer_id": layer_id,
                        "requested_date": requested.isoformat(),
                        "image_date": stamp,
                        "bbox": _bbox(latitude, longitude, span),
                        "retrieved_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
                        "note": "Satellite imagery is an observational product. It is not an official warning.",
                    }
                    return content, meta
                last_error = f"empty image for {stamp}"
            except Exception as exc:
                last_error = str(exc)
    raise RuntimeError(last_error or "Satellite imagery unavailable")
