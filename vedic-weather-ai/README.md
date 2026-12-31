# Vedic Weather AI

Astro-meteorological research platform. Milestone 1 implements the four foundation components:

1. **Astro Engine** — Swiss Ephemeris positions, Lahiri/sidereal conversion, Panchanga, conjunctions
2. **Weather Engine** — live and historical observations from Open-Meteo, MET Norway, and NASA POWER
3. **Correlation Engine** — chronological A/B/C/D experiments
4. **Research Dashboard** — operational weather and experimental astro layers, kept visually distinct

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
