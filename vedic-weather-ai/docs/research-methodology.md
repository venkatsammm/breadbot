# Research methodology

The platform keeps two independent streams:

- Astro research stream: planetary positions, lunar phase, nakshatra, tithi, yoga, karana, conjunctions, aspects
- Meteorological stream: temperature, humidity, pressure, wind, precipitation

## Experiments

| Experiment | Inputs | Purpose |
| --- | --- | --- |
| M0 | Persistence and climatology | Simple benchmark |
| M1 | Previous-day weather features | Meteorological prediction |
| M2 | Cyclical astro variables | Experimental astro-only analysis |
| M3 | Weather + astro | Incremental predictive value |
| M4 | Weather + time-shifted astro | Placebo check |

The critical comparison is M1 against M3 on a chronological holdout. Weather predictors for a day come from the previous day. The combined model changes the rainfall prediction only when the holdout Brier gain is above 0.005 and the block-bootstrap interval stays above zero.

## Validation rules

1. Lock the weather-event threshold before training.
2. Split by time: earlier rows train, later rows test.
3. Never shuffle future observations into training.
4. Report Brier score, MAE, RMSE, precision, recall, and F1.
5. If M3 does not beat M1, record no improvement and keep astronomy as calendar context.

Traditional rules in `backend/data/vedic_rules.json` are hypotheses with source, conditions, and version fields. They are not operational forecast rules.
