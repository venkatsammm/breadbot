# Research methodology

The platform keeps two independent streams:

- Astro research stream: planetary positions, lunar phase, nakshatra, tithi, yoga, karana, conjunctions, aspects
- Meteorological stream: temperature, humidity, pressure, wind, precipitation

## Experiments

| Experiment | Inputs | Purpose |
| --- | --- | --- |
| A | Climatology | Baseline |
| B | Weather features | Meteorological prediction |
| C | Astro variables | Experimental astro-only analysis |
| D | Weather + astro | Incremental predictive value |

The critical comparison is B against D on a chronological holdout.

## Validation rules

1. Lock the weather-event threshold before training.
2. Split by time: earlier rows train, later rows test.
3. Never shuffle future observations into training.
4. Report Brier score, MAE, RMSE, precision, recall, and F1.
5. If D does not beat B, record no improvement.

Traditional rules in `backend/data/vedic_rules.json` are hypotheses with source, conditions, and version fields. They are not operational forecast rules.
