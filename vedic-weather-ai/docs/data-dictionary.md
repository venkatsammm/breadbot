# Data dictionary

## Raw astronomy

| Field | Meaning |
| --- | --- |
| tropical_longitude | Ecliptic longitude of date, 0–360° |
| sidereal_longitude | Tropical longitude minus selected ayanamsha |
| latitude | Ecliptic latitude |
| speed_deg_per_day | Daily motion; negative means retrograde |
| declination | Equatorial declination |
| motion | direct, retrograde, or stationary |

## Panchanga

| Field | Meaning |
| --- | --- |
| tithi | Lunar day from Sun-Moon elongation, 12° each |
| nakshatra | 27 lunar mansions of 13°20' |
| pada | Quarter of a nakshatra |
| yoga | Sun + Moon sidereal longitude division |
| karana | Half-tithi |
| vara | Weekday, sunrise-based when coordinates are supplied |

## Research features

Weather features include lagged precipitation, humidity, pressure, wind, temperature, cloud cover, and seasonal harmonics.

Astro features include lunar phase harmonics, tithi, nakshatra, yoga, declination, selected angular separations, conjunction counts, aspect counts, and retrograde flags.
