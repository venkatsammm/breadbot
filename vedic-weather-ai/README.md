# Vedic Weather AI

Astro-meteorological research platform. The workstation combines a deterministic astronomy engine with identifiable meteorological sources, then tests whether astro-derived features add predictive value.

Implemented surfaces:

1. **Astro Engine** — Swiss Ephemeris positions, Lahiri/Raman/Krishnamurti ayanamsha, Panchanga, conjunctions, transits
2. **Weather Engine** — live and historical observations from Open-Meteo, MET Norway, and NASA POWER
3. **Correlation Engine** — chronological A/B/C/D experiments and holdout verification
4. **Cyclone and satellite layers** — GDACS / NOAA NHC catalogs and NASA GIBS imagery
5. **Research dashboard** — operational weather and experimental astro layers, kept visually distinct
6. **Assistant and reports** — answers and reports assembled from calculated engines, never invented positions or observations

Astrological rules are stored as testable hypotheses. They are never treated as official warnings.

## Run locally

```bash
cd vedic-weather-ai/backend
python3 -m pip install -r requirements.txt
PYTHONPATH=. python3 -m uvicorn app.main:app --reload --port 8000
```

```bash
cd vedic-weather-ai/apps/web
npm install
npm run dev
```

Open `http://localhost:3000`. The Next.js app proxies `/backend/*` to the FastAPI service.

Dashboard pages: Overview, Live Weather, Rainfall, Analysis, Alerts, Cyclones, Satellite, Astro Engine, Research Lab, Verification, Predictions, AI Assistant, Reports, Settings.

## Tests

```bash
cd vedic-weather-ai/backend
PYTHONPATH=. python3 -m pytest -q
```

Sun and Moon longitudes are checked against NASA/JPL Horizons.

## Scientific guardrails

- Training never includes future observations.
- Weather-only and combined models are compared on a later holdout period.
- If astro variables do not improve the weather-only Brier score, the platform records that result.
- Emergency information is limited to official meteorological agencies.
- The assistant does not invent planetary positions or weather values.
