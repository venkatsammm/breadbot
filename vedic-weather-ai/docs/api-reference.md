# API reference

Base path: `/v1`. Timestamps are UTC.

## Auth and settings

- `POST /v1/auth/register`
- `POST /v1/auth/login`
- `GET /v1/users/me`
- `GET /v1/settings`
- `POST /v1/settings`
- `GET /v1/sources`

## Astro

- `GET /v1/astro/positions?datetime=2026-12-31T12:00:00Z&ayanamsha=lahiri`
- `GET /v1/astro/panchanga?datetime=...&latitude=...&longitude=...`
- `GET /v1/astro/nakshatra?datetime=...`
- `GET /v1/astro/lunar-phase?datetime=...`
- `GET /v1/astro/events?datetime=...`
- `GET /v1/astro/transits?datetime=...&days=14&graha=Moon`
- `POST /v1/astro/calculate`

## Weather

- `GET /v1/weather/current?location_id=chennai`
- `GET /v1/weather/forecast?location_id=chennai`
- `GET /v1/weather/historical?location_id=chennai&start_date=2024-01-01&end_date=2024-12-31`
- `GET /v1/weather/rainfall?location_id=chennai`
- `GET /v1/weather/temperature?location_id=chennai`
- `GET /v1/weather/wind?location_id=chennai`
- `GET /v1/weather/pressure?location_id=chennai`
- `GET /v1/weather/alerts?location_id=chennai`

## Cyclones and satellite

- `GET /v1/cyclones/active`
- `GET /v1/cyclones/history?days=180`
- `GET /v1/cyclones/regions?country=India`
- `GET /v1/cyclones/{event_id}`
- `GET /v1/cyclones/{event_id}/track`
- `GET /v1/satellite/layers`
- `GET /v1/satellite/meta?location_id=chennai&layer=true_color`
- `GET /v1/satellite/image?location_id=chennai&layer=true_color`

## Research

- `GET /v1/research/hypotheses`
- `POST /v1/research/experiments/run`
- `GET /v1/research/experiments`
- `GET /v1/research/experiments/{id}`
- `GET /v1/research/correlations`
- `GET /v1/research/validation`

## Combined briefing

- `GET /v1/briefing?location_id=chennai`

The briefing uses modern meteorological values for the operational outlook and calculated Vedic astronomy as research context.

## Predictions, models, assistant

- `POST /v1/predictions/run?location_id=chennai`
- `GET /v1/predictions`
- `GET /v1/predictions/{id}`
- `GET /v1/models`
- `POST /v1/ai/chat`
- `POST /v1/ai/report`
- `GET /v1/ai/reports`

Every weather response includes provider, dataset, and retrieval time. Cyclone and satellite products are observational records, not independent warnings.
