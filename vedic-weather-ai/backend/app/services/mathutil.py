"""Reproducible astronomical and statistical helpers."""

from __future__ import annotations

import math
from typing import Iterable


def normalize_deg(value: float) -> float:
    return value % 360.0


def angular_separation(lon1: float, lon2: float) -> float:
    """Smallest absolute separation between two ecliptic longitudes."""
    delta = abs(normalize_deg(lon1) - normalize_deg(lon2))
    return min(delta, 360.0 - delta)


def unwrap_longitudes(values: Iterable[float]) -> list[float]:
    """Unwrap a longitude series so 0/360 crossings do not create false jumps."""
    series = [normalize_deg(v) for v in values]
    if not series:
        return []
    unwrapped = [series[0]]
    for current in series[1:]:
        previous = unwrapped[-1]
        delta = current - (previous % 360.0)
        if delta > 180.0:
            delta -= 360.0
        elif delta < -180.0:
            delta += 360.0
        unwrapped.append(previous + delta)
    return unwrapped


def angular_velocity(lon_t: float, lon_t_dt: float, delta_days: float) -> float:
    if delta_days == 0:
        raise ValueError("delta_days must be non-zero")
    unwrapped = unwrap_longitudes([lon_t, lon_t_dt])
    return (unwrapped[1] - unwrapped[0]) / delta_days


def rainfall_anomaly(observed: float, climatology: float) -> float:
    return observed - climatology


def standardized_anomaly(value: float, mean: float, std: float) -> float | None:
    if std == 0 or math.isnan(std):
        return None
    return (value - mean) / std


def mae(y_true: list[float], y_pred: list[float]) -> float:
    n = len(y_true)
    if n == 0:
        raise ValueError("empty series")
    return sum(abs(a - b) for a, b in zip(y_true, y_pred, strict=True)) / n


def rmse(y_true: list[float], y_pred: list[float]) -> float:
    n = len(y_true)
    if n == 0:
        raise ValueError("empty series")
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(y_true, y_pred, strict=True)) / n)


def brier_score(probabilities: list[float], outcomes: list[int]) -> float:
    n = len(probabilities)
    if n == 0:
        raise ValueError("empty series")
    return sum((p - o) ** 2 for p, o in zip(probabilities, outcomes, strict=True)) / n


def logistic(z: float) -> float:
    if z >= 0:
        ez = math.exp(-z)
        return 1.0 / (1.0 + ez)
    ez = math.exp(z)
    return ez / (1.0 + ez)
