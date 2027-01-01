from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.config import API_PREFIX, APP_NAME, APP_VERSION, DATA_DIR, DEFAULT_AYANAMSHA, DEFAULT_CONJUNCTION_ORB_DEG
from app.db import (
    get_experiment,
    get_prediction,
    get_setting,
    init_db,
    list_experiments,
    list_predictions,
    list_reports,
    save_prediction,
    set_setting,
)
from app.services.ai_orchestrator import analyze, generate_report
from app.services.analysis_engine import analyze_variable
from app.services.briefing_engine import build_briefing
from app.services.astro_engine import (
    calculate_positions,
    calculate_transits,
    engine_metadata,
    find_conjunctions,
    lunar_phase,
    traditional_aspects,
)
from app.services.auth_service import authenticate, register_user, user_from_token
from app.services.cyclone_engine import cyclone_detail, cyclone_track, regional_activity, search_cyclones
from app.services.satellite_engine import available_layers, fetch_image
from app.services.locations import list_locations, resolve_location
from app.services.panchanga import calculate_panchanga, daily_astro_features
from app.services.research_engine import default_research_request, run_experiment
from app.services.rules import list_rules, match_rules
from app.services.weather_engine import (
    WeatherSourceError,
    default_historical_window,
    fetch_alerts,
    fetch_current,
    fetch_cyclones,
    fetch_historical,
)

app = FastAPI(title=APP_NAME, version=APP_VERSION)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class CalculateRequest(BaseModel):
    datetime: str
    latitude: float | None = None
    longitude: float | None = None
    ayanamsha: str = DEFAULT_AYANAMSHA
    zodiac: str = "sidereal"
    topocentric: bool = False
    conjunction_orb_deg: float = DEFAULT_CONJUNCTION_ORB_DEG


class ResearchRequest(BaseModel):
    location_id: str | None = "chennai"
    latitude: float | None = None
    longitude: float | None = None
    start_date: str | None = None
    end_date: str | None = None
    rain_threshold_mm: float = 2.5
    ayanamsha: str = DEFAULT_AYANAMSHA
    hypothesis: str | None = None


class LocationQuery(BaseModel):
    location_id: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class AuthRequest(BaseModel):
    email: str
    password: str


class ChatRequest(BaseModel):
    question: str
    location_id: str = "chennai"


class ReportRequest(BaseModel):
    report_type: str = "daily_weather"
    location_id: str = "chennai"


class SettingsRequest(BaseModel):
    ayanamsha: str | None = None
    default_location: str | None = None


@app.on_event("startup")
def startup() -> None:
    init_db()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _location(
    location_id: str | None,
    latitude: float | None,
    longitude: float | None,
) -> dict[str, Any]:
    try:
        return resolve_location(location_id, latitude, longitude)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=f"Unknown location: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "service": APP_NAME, "version": APP_VERSION, "time_utc": _now()}


@app.get(f"{API_PREFIX}/locations")
def locations() -> dict[str, Any]:
    return {"locations": list_locations(), "source": "platform registry"}


@app.get(f"{API_PREFIX}/astro/positions")
def astro_positions(
    datetime_utc: str = Query(alias="datetime"),
    ayanamsha: str = DEFAULT_AYANAMSHA,
    zodiac: str = "sidereal",
    latitude: float | None = None,
    longitude: float | None = None,
    topocentric: bool = False,
) -> dict[str, Any]:
    try:
        return calculate_positions(datetime_utc, latitude, longitude, ayanamsha, zodiac, topocentric)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get(f"{API_PREFIX}/astro/panchanga")
def astro_panchanga(
    datetime_utc: str = Query(alias="datetime"),
    ayanamsha: str = DEFAULT_AYANAMSHA,
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict[str, Any]:
    try:
        return calculate_panchanga(datetime_utc, latitude, longitude, ayanamsha)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get(f"{API_PREFIX}/astro/nakshatra")
def astro_nakshatra(
    datetime_utc: str = Query(alias="datetime"),
    ayanamsha: str = DEFAULT_AYANAMSHA,
) -> dict[str, Any]:
    panchanga = calculate_panchanga(datetime_utc, ayanamsha=ayanamsha)
    return {
        "timestamp_utc": panchanga["timestamp_utc"],
        "nakshatra": panchanga["nakshatra"],
        "sun_nakshatra": panchanga["sun_nakshatra"],
        "ayanamsha": ayanamsha,
    }


@app.get(f"{API_PREFIX}/astro/lunar-phase")
def astro_lunar_phase(datetime_utc: str = Query(alias="datetime")) -> dict[str, Any]:
    positions = calculate_positions(datetime_utc, zodiac="tropical", ayanamsha="tropical")
    return {"timestamp_utc": positions["timestamp_utc"], **lunar_phase(positions)}


@app.get(f"{API_PREFIX}/astro/events")
def astro_events(
    datetime_utc: str = Query(alias="datetime"),
    ayanamsha: str = DEFAULT_AYANAMSHA,
    conjunction_orb_deg: float = DEFAULT_CONJUNCTION_ORB_DEG,
) -> dict[str, Any]:
    positions = calculate_positions(datetime_utc, ayanamsha=ayanamsha, zodiac="sidereal")
    return {
        "timestamp_utc": positions["timestamp_utc"],
        "conjunctions": find_conjunctions(positions, conjunction_orb_deg),
        "traditional_aspects": traditional_aspects(positions),
        "retrogrades": [item["graha"] for item in positions["raw_positions"] if item["motion"] == "retrograde"],
    }


@app.get(f"{API_PREFIX}/astro/retrogrades")
def astro_retrogrades(datetime_utc: str = Query(alias="datetime")) -> dict[str, Any]:
    positions = calculate_positions(datetime_utc, zodiac="tropical", ayanamsha="tropical")
    return {
        "timestamp_utc": positions["timestamp_utc"],
        "bodies": [
            {"graha": item["graha"], "motion": item["motion"], "speed_deg_per_day": item["speed_deg_per_day"]}
            for item in positions["raw_positions"]
        ],
    }


@app.post(f"{API_PREFIX}/astro/calculate")
def astro_calculate(payload: CalculateRequest) -> dict[str, Any]:
    positions = calculate_positions(
        payload.datetime,
        payload.latitude,
        payload.longitude,
        payload.ayanamsha,
        payload.zodiac,
        payload.topocentric,
    )
    panchanga = calculate_panchanga(payload.datetime, payload.latitude, payload.longitude, payload.ayanamsha)
    features = daily_astro_features(payload.datetime, payload.latitude, payload.longitude, payload.ayanamsha)
    return {
        "positions": positions,
        "panchanga": panchanga,
        "conjunctions": find_conjunctions(positions, payload.conjunction_orb_deg),
        "rule_matches": match_rules(features),
        "engine": engine_metadata(),
    }


@app.get(f"{API_PREFIX}/weather/current")
def weather_current(
    location_id: str | None = "chennai",
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict[str, Any]:
    location = _location(location_id, latitude, longitude)
    try:
        data = fetch_current(location["latitude"], location["longitude"], location.get("timezone", "UTC"))
    except WeatherSourceError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {**data, "location": location}


@app.get(f"{API_PREFIX}/weather/forecast")
@app.get(f"{API_PREFIX}/weather/hourly")
@app.get(f"{API_PREFIX}/weather/daily")
def weather_forecast(
    location_id: str | None = "chennai",
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict[str, Any]:
    return weather_current(location_id, latitude, longitude)


@app.get(f"{API_PREFIX}/weather/historical")
@app.get(f"{API_PREFIX}/weather/rainfall")
def weather_historical(
    location_id: str | None = "chennai",
    latitude: float | None = None,
    longitude: float | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
) -> dict[str, Any]:
    location = _location(location_id, latitude, longitude)
    if not start_date or not end_date:
        start_date, end_date = default_historical_window(365)
    try:
        data = fetch_historical(
            location["latitude"],
            location["longitude"],
            start_date,
            end_date,
            location.get("timezone", "UTC"),
        )
    except WeatherSourceError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {**data, "location": location}


@app.get(f"{API_PREFIX}/weather/alerts")
def weather_alerts(
    location_id: str | None = "chennai",
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict[str, Any]:
    location = _location(location_id, latitude, longitude)
    return {"location": location, **fetch_alerts(location["latitude"], location["longitude"], location.get("country"))}


@app.get(f"{API_PREFIX}/cyclones/active")
def cyclones_active() -> dict[str, Any]:
    catalog = search_cyclones(days=90, current_only=False)
    return {
        "active": catalog["active"],
        "nhc_active": catalog["nhc_active"],
        "source": catalog["source"],
        "disclaimer": catalog["disclaimer"],
        "errors": catalog["errors"],
    }


@app.get(f"{API_PREFIX}/research/hypotheses")
def research_hypotheses() -> dict[str, Any]:
    return {
        "rules": list_rules(),
        "disclaimer": "These records are research hypotheses. They are not operational forecast rules.",
    }


@app.post(f"{API_PREFIX}/research/experiments")
@app.post(f"{API_PREFIX}/research/experiments/run")
def research_run(payload: ResearchRequest) -> dict[str, Any]:
    location = _location(payload.location_id, payload.latitude, payload.longitude)
    request = default_research_request(location)
    if payload.start_date:
        request["start_date"] = payload.start_date
    if payload.end_date:
        request["end_date"] = payload.end_date
    request["rain_threshold_mm"] = payload.rain_threshold_mm
    request["ayanamsha"] = payload.ayanamsha
    if payload.hypothesis:
        request["hypothesis"] = payload.hypothesis
    try:
        return run_experiment(request)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get(f"{API_PREFIX}/research/experiments")
def research_list() -> dict[str, Any]:
    return {"experiments": list_experiments()}


@app.get(f"{API_PREFIX}/research/experiments/{{experiment_id}}")
def research_get(experiment_id: str) -> dict[str, Any]:
    record = get_experiment(experiment_id)
    if not record:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return record


@app.get(f"{API_PREFIX}/research/experiments/{{experiment_id}}/results")
def research_results(experiment_id: str) -> dict[str, Any]:
    return research_get(experiment_id)


@app.post(f"{API_PREFIX}/predictions/run")
def predictions_run(
    location_id: str | None = "chennai",
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict[str, Any]:
    location = _location(location_id, latitude, longitude)
    try:
        weather = fetch_current(location["latitude"], location["longitude"], location.get("timezone", "UTC"))
    except WeatherSourceError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    now = _now()
    panchanga = calculate_panchanga(now, location["latitude"], location["longitude"])
    features = daily_astro_features(now, location["latitude"], location["longitude"])
    daily = weather.get("daily") or {}
    rain_prob = None
    expected = None
    if daily.get("precipitation_sum"):
        expected = daily["precipitation_sum"][0]
        rain_prob = min(0.95, max(0.05, float(expected) / 20.0))
    payload = {
        "prediction_id": f"pred_{location['id']}_{now[:10]}",
        "location": location,
        "issued_at_utc": now,
        "valid_from": daily.get("time", [None])[0],
        "valid_to": daily.get("time", [None, None])[1] if daily.get("time") else None,
        "weather_model": {
            "source": weather["source"],
            "expected_rainfall_mm": expected,
            "rainfall_probability_proxy": rain_prob,
            "note": "Probability proxy is derived from the meteorological precipitation forecast for display only.",
        },
        "experimental_astro_model": {
            "validated": False,
            "panchanga": panchanga,
            "rule_matches": match_rules(features, country=location.get("country")),
            "note": "Astro output is an experimental research layer and is not a forecast.",
        },
        "official_alert": fetch_alerts(location["latitude"], location["longitude"], location.get("country")),
        "combined_briefing": build_briefing(
            None if location.get("id") == "custom" else location.get("id"),
            location["latitude"],
            location["longitude"],
        ),
        "model_version": APP_VERSION,
        "sources": ["Open-Meteo", "Swiss Ephemeris", "Vedic rule registry"],
        "disclaimer": "Emergency decisions must follow official meteorological warnings.",
    }
    save_prediction(payload["prediction_id"], payload)
    return payload


@app.get(f"{API_PREFIX}/briefing")
def briefing(
    location_id: str | None = "chennai",
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict[str, Any]:
    try:
        return build_briefing(location_id, latitude, longitude)
    except WeatherSourceError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=f"Unknown location: {exc}") from exc


@app.get(f"{API_PREFIX}/overview")
def overview(location_id: str = "chennai") -> dict[str, Any]:
    location = _location(location_id, None, None)
    now = _now()
    try:
        weather = fetch_current(location["latitude"], location["longitude"], location.get("timezone", "UTC"))
    except WeatherSourceError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    panchanga = calculate_panchanga(now, location["latitude"], location["longitude"])
    positions = calculate_positions(now, location["latitude"], location["longitude"])
    features = daily_astro_features(now, location["latitude"], location["longitude"])
    return {
        "generated_at_utc": now,
        "location": location,
        "weather": weather,
        "panchanga": panchanga,
        "positions": positions,
        "rule_matches": match_rules(features, country=location.get("country")),
        "alerts": fetch_alerts(location["latitude"], location["longitude"], location.get("country")),
        "cyclones": search_cyclones(days=60, current_only=False),
        "briefing": build_briefing(location_id),
        "engine": engine_metadata(),
        "principles": [
            "Astronomy calculations are deterministic and reproducible.",
            "Astro-derived signals are evaluated independently of meteorological models.",
            "No astrological hypothesis is presented as a proven weather mechanism.",
            "Emergency alerts rely on authoritative meteorological sources.",
        ],
    }


def _bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    if authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1]
    return authorization


@app.post(f"{API_PREFIX}/auth/register")
def auth_register(payload: AuthRequest) -> dict[str, Any]:
    try:
        return register_user(payload.email, payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post(f"{API_PREFIX}/auth/login")
def auth_login(payload: AuthRequest) -> dict[str, Any]:
    try:
        return authenticate(payload.email, payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc


@app.get(f"{API_PREFIX}/users/me")
def users_me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = user_from_token(_bearer(authorization))
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


@app.get(f"{API_PREFIX}/astro/transits")
def astro_transits(
    datetime_utc: str = Query(alias="datetime"),
    days: int = 14,
    graha: str = "Moon",
    ayanamsha: str = DEFAULT_AYANAMSHA,
) -> dict[str, Any]:
    try:
        return calculate_transits(datetime_utc, days=min(days, 60), graha=graha, ayanamsha=ayanamsha)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get(f"{API_PREFIX}/weather/temperature")
@app.get(f"{API_PREFIX}/weather/wind")
@app.get(f"{API_PREFIX}/weather/pressure")
def weather_variable_analysis(
    request: Request,
    location_id: str | None = "chennai",
    latitude: float | None = None,
    longitude: float | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
) -> dict[str, Any]:
    location = _location(location_id, latitude, longitude)
    variable = request.url.path.rsplit("/", 1)[-1]
    if not start_date or not end_date:
        start_date, end_date = default_historical_window(90)
    try:
        result = analyze_variable(
            location["latitude"],
            location["longitude"],
            start_date,
            end_date,
            location.get("timezone", "UTC"),
            variable,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"location": location, **result}


@app.get(f"{API_PREFIX}/cyclones/history")
def cyclones_history(days: int = 365) -> dict[str, Any]:
    return search_cyclones(days=min(days, 400), current_only=False)


@app.get(f"{API_PREFIX}/cyclones/regions")
def cyclones_regions(country: str | None = None) -> dict[str, Any]:
    return regional_activity(country)


@app.get(f"{API_PREFIX}/cyclones/{{event_id}}")
def cyclones_get(event_id: str) -> dict[str, Any]:
    try:
        return cyclone_detail(event_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Cyclone not found") from exc


@app.get(f"{API_PREFIX}/cyclones/{{event_id}}/track")
def cyclones_track(event_id: str) -> dict[str, Any]:
    try:
        detail = cyclone_detail(event_id)
        return cyclone_track(event_id, detail.get("episode_id"))
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Cyclone not found") from exc


@app.get(f"{API_PREFIX}/cyclones/{{event_id}}/forecast")
def cyclones_forecast(event_id: str) -> dict[str, Any]:
    track = cyclones_track(event_id)
    return {
        **track,
        "note": "GDACS geometry includes agency track points. This platform does not issue an independent forecast track.",
    }


@app.get(f"{API_PREFIX}/satellite/layers")
def satellite_layers() -> dict[str, Any]:
    return {"layers": available_layers(), "provider": "NASA GIBS"}


@app.get(f"{API_PREFIX}/satellite/image")
def satellite_image(
    location_id: str | None = "chennai",
    latitude: float | None = None,
    longitude: float | None = None,
    layer: str = "true_color",
    date: str | None = None,
) -> Response:
    location = _location(location_id, latitude, longitude)
    try:
        content, meta = fetch_image(location["latitude"], location["longitude"], layer, date)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    headers = {
        "X-Image-Date": meta["image_date"],
        "X-Image-Layer": meta["layer"],
        "X-Image-Provider": meta["provider"],
    }
    return Response(content=content, media_type="image/jpeg", headers=headers)


@app.get(f"{API_PREFIX}/satellite/meta")
def satellite_meta(
    location_id: str | None = "chennai",
    layer: str = "true_color",
    date: str | None = None,
) -> dict[str, Any]:
    location = _location(location_id, None, None)
    try:
        _, meta = fetch_image(location["latitude"], location["longitude"], layer, date)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {"location": location, **meta}


@app.get(f"{API_PREFIX}/sources")
def data_sources() -> dict[str, Any]:
    import json

    return {"sources": json.loads((DATA_DIR / "data_sources.json").read_text())}


@app.get(f"{API_PREFIX}/research/correlations")
def research_correlations() -> dict[str, Any]:
    experiments = list_experiments()
    latest = get_experiment(experiments[0]["experiment_id"]) if experiments else None
    return {
        "latest_experiment_id": latest["experiment_id"] if latest else None,
        "correlations": latest["result"].get("correlations") if latest else [],
        "note": "Correlations are descriptive. They are not causal findings.",
    }


@app.get(f"{API_PREFIX}/research/validation")
def research_validation() -> dict[str, Any]:
    experiments = []
    for item in list_experiments()[:10]:
        record = get_experiment(item["experiment_id"])
        if record:
            experiments.append(
                {
                    "experiment_id": record["experiment_id"],
                    "created_at": record["created_at"],
                    "comparison": record["result"].get("critical_comparison"),
                    "classification": record["result"].get("classification"),
                    "conclusion": record["result"].get("conclusion"),
                }
            )
    return {"experiments": experiments}


@app.get(f"{API_PREFIX}/predictions")
def predictions_history() -> dict[str, Any]:
    return {"predictions": list_predictions()}


@app.get(f"{API_PREFIX}/predictions/{{prediction_id}}")
def predictions_get(prediction_id: str) -> dict[str, Any]:
    record = get_prediction(prediction_id)
    if not record:
        raise HTTPException(status_code=404, detail="Prediction not found")
    return record


@app.get(f"{API_PREFIX}/models")
def models() -> dict[str, Any]:
    return {
        "models": [
            {"id": "weather-forecast", "type": "operational", "provider": "Open-Meteo / MET Norway"},
            {"id": "research-0.2.0", "type": "experimental", "provider": "Vedic Weather AI research engine"},
        ]
    }


@app.get(f"{API_PREFIX}/models/{{model_id}}/metrics")
def model_metrics(model_id: str) -> dict[str, Any]:
    validation = research_validation()
    return {"model_id": model_id, "validation": validation}


@app.post(f"{API_PREFIX}/ai/analyze")
@app.post(f"{API_PREFIX}/ai/chat")
def ai_chat(payload: ChatRequest) -> dict[str, Any]:
    try:
        return analyze(payload.question, payload.location_id)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post(f"{API_PREFIX}/ai/report")
def ai_report(payload: ReportRequest) -> dict[str, Any]:
    try:
        return generate_report(payload.report_type, payload.location_id)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get(f"{API_PREFIX}/ai/reports")
def ai_reports() -> dict[str, Any]:
    return {"reports": list_reports()}


@app.get(f"{API_PREFIX}/settings")
def settings_get() -> dict[str, Any]:
    return {
        "ayanamsha": get_setting("ayanamsha", DEFAULT_AYANAMSHA),
        "default_location": get_setting("default_location", "chennai"),
        "sources": data_sources()["sources"],
    }


@app.post(f"{API_PREFIX}/settings")
def settings_set(payload: SettingsRequest) -> dict[str, Any]:
    if payload.ayanamsha:
        set_setting("ayanamsha", payload.ayanamsha)
    if payload.default_location:
        set_setting("default_location", payload.default_location)
    return settings_get()
