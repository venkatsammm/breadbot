# Architecture

Milestone 1 uses a modular backend rather than a full microservice split.

- `apps/web` — Next.js research workstation
- `backend/app/services/astro_engine.py` — Swiss Ephemeris calculations
- `backend/app/services/panchanga.py` — Vedic classifications derived from stored positions
- `backend/app/services/weather_engine.py` — identifiable meteorological sources with fallbacks
- `backend/app/services/research_engine.py` — feature matching and chronological experiments
- SQLite — cache, experiment registry, audit log

Raw astronomical positions are stored separately from derived Vedic classifications so later interpretive systems can be tested without recalculating the sky.

Later milestones can split ingestion, satellite processing, and model workers without changing the research contract: weather-only versus combined evaluation on unseen periods.
