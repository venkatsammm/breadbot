"""Configurable Vedic research-rule matching. Rules are hypotheses, not warnings."""

from __future__ import annotations

import json
from typing import Any

from app.config import DATA_DIR, DEFAULT_CONJUNCTION_ORB_DEG

RULES: list[dict[str, Any]] = json.loads((DATA_DIR / "vedic_rules.json").read_text())


def list_rules() -> list[dict[str, Any]]:
    return RULES


def match_rules(
    features: dict[str, Any],
    country: str | None = None,
    conjunction_orb_deg: float = DEFAULT_CONJUNCTION_ORB_DEG,
) -> list[dict[str, Any]]:
    matches = []
    for rule in RULES:
        applicability = rule["geographic_applicability"]
        if applicability == "india" and country and country.lower() != "india":
            continue
        conditions = rule["conditions"]
        feature = conditions.get("feature")
        matched = False
        evidence: dict[str, Any] = {}

        if feature == "lunar_phase_bucket":
            matched = features.get("lunar_phase_bucket") in conditions["values"]
            evidence = {"lunar_phase_bucket": features.get("lunar_phase_bucket")}
        elif feature == "moon_nakshatra":
            season_ok = True
            if conditions.get("season") == "indian_monsoon":
                season_ok = bool(features.get("indian_monsoon_season"))
            matched = season_ok and features.get("moon_nakshatra") in conditions["values"]
            evidence = {
                "moon_nakshatra": features.get("moon_nakshatra"),
                "indian_monsoon_season": features.get("indian_monsoon_season"),
            }
        elif feature == "jupiter_saturn_separation_deg":
            value = float(features.get("jupiter_saturn_separation_deg", 999))
            matched = value < conjunction_orb_deg
            evidence = {"jupiter_saturn_separation_deg": value, "orb_deg": conjunction_orb_deg}
        elif feature == "traditional_aspect_count":
            matched = int(features.get("aspect_count", 0)) > 0
            evidence = {"aspect_count": features.get("aspect_count")}
        elif feature == "moon_declination_abs_deg":
            value = abs(float(features.get("moon_declination") or 0))
            matched = value >= float(conditions["value"])
            evidence = {"moon_declination_abs_deg": value}

        if matched:
            matches.append(
                {
                    "rule_id": rule["rule_id"],
                    "confidence_classification": rule["confidence_classification"],
                    "expected_weather_variable": rule["expected_weather_variable"],
                    "interpretation": rule["interpretation"],
                    "evidence": evidence,
                    "disclaimer": "Hypothesis match only. Not an official weather warning.",
                }
            )
    return matches
