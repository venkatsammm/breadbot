"""Local account storage for the research workstation."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from app.db import connect

TOKEN_HOURS = 24


def _hash_password(password: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 120_000).hex()


def register_user(email: str, password: str, role: str = "researcher") -> dict[str, Any]:
    email = email.strip().lower()
    if "@" not in email or len(password) < 8:
        raise ValueError("Use a valid email and a password of at least 8 characters")
    salt = secrets.token_hex(16)
    with connect() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise ValueError("Email already registered")
        cursor = conn.execute(
            "INSERT INTO users(email, password_hash, salt, role, created_at) VALUES (?, ?, ?, ?, ?)",
            (email, _hash_password(password, salt), salt, role, datetime.now(timezone.utc).isoformat()),
        )
        user_id = cursor.lastrowid
    return {"id": user_id, "email": email, "role": role}


def authenticate(email: str, password: str) -> dict[str, Any]:
    email = email.strip().lower()
    with connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not row or not hmac.compare_digest(row["password_hash"], _hash_password(password, row["salt"])):
        raise ValueError("Invalid email or password")
    token = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)
    with connect() as conn:
        conn.execute(
            "INSERT INTO sessions(token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, row["id"], expires.isoformat()),
        )
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": expires.isoformat(),
        "user": {"id": row["id"], "email": row["email"], "role": row["role"]},
    }


def user_from_token(token: str | None) -> dict[str, Any] | None:
    if not token:
        return None
    with connect() as conn:
        row = conn.execute(
            """
            SELECT users.id, users.email, users.role, sessions.expires_at
            FROM sessions JOIN users ON users.id = sessions.user_id
            WHERE sessions.token = ?
            """,
            (token,),
        ).fetchone()
    if not row:
        return None
    if datetime.fromisoformat(row["expires_at"]) < datetime.now(timezone.utc):
        return None
    return {"id": row["id"], "email": row["email"], "role": row["role"]}
