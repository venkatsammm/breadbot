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


def audit(action: str, detail: str | None = None) -> None:
    with connect() as conn:
        conn.execute(
            "INSERT INTO audit_logs(action, timestamp, detail) VALUES (?, ?, ?)",
            (action, datetime.now(timezone.utc).isoformat(), detail),
        )
