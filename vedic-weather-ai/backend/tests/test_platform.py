from app.services.analysis_engine import summarize_series
from app.services.auth_service import authenticate, register_user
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
