from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from typing import Any

from app.config import CACHE_DIR, DATA_DIR, DB_PATH


def connect() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with connect() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS cache (
                cache_key TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS research_experiments (
                experiment_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                request_json TEXT NOT NULL,
                result_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                action TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                detail TEXT
            );
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                salt TEXT NOT NULL,
                role TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                expires_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS ai_reports (
                report_id TEXT PRIMARY KEY,
                report_type TEXT NOT NULL,
                location_id TEXT,
                created_at TEXT NOT NULL,
                content_json TEXT NOT NULL,
                source_references TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS predictions (
                prediction_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                payload_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )


def cache_get(cache_key: str) -> Any | None:
    with connect() as conn:
        row = conn.execute("SELECT payload FROM cache WHERE cache_key = ?", (cache_key,)).fetchone()
    if not row:
        return None
    return json.loads(row["payload"])


def cache_set(cache_key: str, payload: Any) -> None:
    with connect() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO cache(cache_key, payload, created_at) VALUES (?, ?, ?)",
            (cache_key, json.dumps(payload), datetime.now(timezone.utc).isoformat()),
        )


def save_experiment(experiment_id: str, request: dict[str, Any], result: dict[str, Any]) -> None:
    with connect() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO research_experiments(experiment_id, created_at, request_json, result_json)
            VALUES (?, ?, ?, ?)
            """,
            (
                experiment_id,
                datetime.now(timezone.utc).isoformat(),
                json.dumps(request),
                json.dumps(result),
            ),
        )


def list_experiments() -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT experiment_id, created_at, request_json FROM research_experiments ORDER BY created_at DESC"
        ).fetchall()
    return [
        {
            "experiment_id": row["experiment_id"],
            "created_at": row["created_at"],
            "request": json.loads(row["request_json"]),
        }
        for row in rows
    ]


def get_experiment(experiment_id: str) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT * FROM research_experiments WHERE experiment_id = ?",
            (experiment_id,),
        ).fetchone()
    if not row:
        return None
    return {
        "experiment_id": row["experiment_id"],
        "created_at": row["created_at"],
        "request": json.loads(row["request_json"]),
        "result": json.loads(row["result_json"]),
    }


def save_report(record: dict[str, Any]) -> None:
    with connect() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO ai_reports(report_id, report_type, location_id, created_at, content_json, source_references)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                record["report_id"],
                record["report_type"],
                record.get("location_id"),
                record["created_at"],
                json.dumps(record["content"]),
                json.dumps(record["source_references"]),
            ),
        )


def list_reports() -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute("SELECT * FROM ai_reports ORDER BY created_at DESC").fetchall()
    return [
        {
            "report_id": row["report_id"],
            "report_type": row["report_type"],
            "location_id": row["location_id"],
            "created_at": row["created_at"],
            "content": json.loads(row["content_json"]),
            "source_references": json.loads(row["source_references"]),
        }
        for row in rows
    ]


def save_prediction(prediction_id: str, payload: dict[str, Any]) -> None:
    with connect() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO predictions(prediction_id, created_at, payload_json) VALUES (?, ?, ?)",
            (prediction_id, datetime.now(timezone.utc).isoformat(), json.dumps(payload)),
        )


def list_predictions() -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute("SELECT * FROM predictions ORDER BY created_at DESC LIMIT 50").fetchall()
    return [
        {"prediction_id": row["prediction_id"], "created_at": row["created_at"], **json.loads(row["payload_json"])}
        for row in rows
    ]


def get_prediction(prediction_id: str) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute("SELECT * FROM predictions WHERE prediction_id = ?", (prediction_id,)).fetchone()
    if not row:
        return None
    return {"prediction_id": row["prediction_id"], "created_at": row["created_at"], **json.loads(row["payload_json"])}


def get_setting(key: str, default: str | None = None) -> str | None:
    with connect() as conn:
        row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def set_setting(key: str, value: str) -> None:
    with connect() as conn:
        conn.execute("INSERT OR REPLACE INTO settings(key, value) VALUES (?, ?)", (key, value))


def audit(action: str, detail: str | None = None) -> None:
    with connect() as conn:
        conn.execute(
            "INSERT INTO audit_logs(action, timestamp, detail) VALUES (?, ?, ?)",
            (action, datetime.now(timezone.utc).isoformat(), detail),
        )
