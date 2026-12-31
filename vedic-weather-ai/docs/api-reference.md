# API reference

Base path: `/v1`. Timestamps are UTC.

## Astro

- `GET /v1/astro/positions?datetime=2026-12-31T12:00:00Z&ayanamsha=lahiri`
- `GET /v1/astro/panchanga?datetime=...&latitude=...&longitude=...`
- `GET /v1/astro/nakshatra?datetime=...`
- `GET /v1/astro/lunar-phase?datetime=...`
- `GET /v1/astro/events?datetime=...`
- `POST /v1/astro/calculate`

## Weather

- `GET /v1/weather/current?location_id=chennai`
- `GET /v1/weather/forecast?location_id=chennai`
- `GET /v1/weather/historical?location_id=chennai&start_date=2024-01-01&end_date=2024-12-31`
- `GET /v1/weather/alerts?location_id=chennai`
- `GET /v1/cyclones/active`

## Research

- `GET /v1/research/hypotheses`
- `POST /v1/research/experiments/run`
- `GET /v1/research/experiments`
- `GET /v1/research/experiments/{id}`

## Predictions

- `POST /v1/predictions/run?location_id=chennai`

Every weather response includes provider, dataset, and retrieval time.
