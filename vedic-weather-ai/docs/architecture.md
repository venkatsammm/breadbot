# Architecture

The platform uses a modular backend rather than a full microservice split.

- `apps/web` — Next.js research workstation
- `backend/app/services/astro_engine.py` — Swiss Ephemeris calculations and transits
- `backend/app/services/panchanga.py` — Vedic classifications derived from stored positions
- `backend/app/services/weather_engine.py` — identifiable meteorological sources with fallbacks
- `backend/app/services/analysis_engine.py` — historical temperature, wind, and pressure summaries
- `backend/app/services/cyclone_engine.py` — GDACS and NOAA NHC tropical cyclone records
- `backend/app/services/satellite_engine.py` — NASA GIBS imagery
- `backend/app/services/research_engine.py` — feature matching and chronological experiments
- `backend/app/services/ai_orchestrator.py` — question routing over calculated engines
- `backend/app/services/auth_service.py` — local researcher accounts
- SQLite — cache, experiment registry, predictions, reports, settings, and audit log

Raw astronomical positions are stored separately from derived Vedic classifications so later interpretive systems can be tested without recalculating the sky.

The research contract stays the same as the catalog grows: weather-only versus combined evaluation on unseen periods. Official warnings remain outside the experimental engine.
