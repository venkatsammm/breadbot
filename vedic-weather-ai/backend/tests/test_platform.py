from app.services.analysis_engine import summarize_series
from app.services.auth_service import authenticate, register_user
from app.services.briefing_engine import compose_briefing
from app.db import init_db


def test_summarize_series_ignores_missing_values():
    summary = summarize_series([1.0, None, 3.0])
    assert summary["count"] == 2
    assert summary["mean"] == 2.0
    assert summary["total"] == 4.0


def test_register_and_login_round_trip(tmp_path, monkeypatch):
    monkeypatch.setattr("app.db.DB_PATH", tmp_path / "test.sqlite3")
    monkeypatch.setattr("app.db.DATA_DIR", tmp_path)
    monkeypatch.setattr("app.db.CACHE_DIR", tmp_path / "cache")
    init_db()
    user = register_user("researcher@example.com", "password123")
    session = authenticate("researcher@example.com", "password123")
    assert user["email"] == "researcher@example.com"
    assert session["user"]["email"] == "researcher@example.com"
    assert session["access_token"]


def test_compose_briefing_uses_modern_and_astro_values():
    briefing = compose_briefing(
        location={"id": "chennai", "name": "Chennai"},
        weather={
            "current": {
                "temperature_2m": 25.4,
                "relative_humidity_2m": 85.0,
                "pressure_msl": 1015.7,
                "wind_speed_10m": 20.5,
                "precipitation": 0.0,
            },
            "daily": {
                "time": ["2026-12-31", "2027-01-01"],
                "precipitation_sum": [0.0, 1.2],
                "temperature_2m_max": [25.4, 29.0],
                "temperature_2m_min": [24.1, 23.9],
            },
            "source": {"provider": "MET Norway"},
        },
        panchanga={
            "ayanamsha": "lahiri",
            "vara": {"name": "Wednesday"},
            "tithi": {"name": "Navami", "paksha": "krishna"},
            "nakshatra": {"name": "Chitra", "pada": 2},
            "yoga": {"name": "Atiganda"},
            "karana": {"name": "Taitila"},
            "lunar_phase": {"phase_name": "last_quarter"},
        },
        positions={"raw_positions": [{"graha": "Moon", "sidereal_longitude": 176.7, "sign": "Virgo", "motion": "direct"}]},
        rule_matches=[{"rule_id": "VW-ASPECT-01"}],
        validation={"note": "The issued rainfall outlook therefore stays with modern meteorology."},
        issued_at_utc="2026-12-31T17:00:00Z",
    )
    summary = briefing["combined"]["summary"]
    assert "MET Norway" in summary
    assert "25.4 °C" in summary
    assert "Chitra pada 2" in summary
    assert "VW-ASPECT-01" in summary
    assert briefing["combined"]["operational_rainfall_mm"] == 0.0
    assert briefing["combined"]["astro_used_as"] == "research_context"
