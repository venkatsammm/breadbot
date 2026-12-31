from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
EPHE_DIR = DATA_DIR / "ephe"
DB_PATH = DATA_DIR / "vedic_weather.sqlite3"
CACHE_DIR = DATA_DIR / "cache"

APP_NAME = "Vedic Weather AI"
APP_VERSION = "0.2.0"
API_PREFIX = "/v1"

DEFAULT_AYANAMSHA = "lahiri"
DEFAULT_CONJUNCTION_ORB_DEG = 8.0
DEFAULT_RAIN_THRESHOLD_MM = 2.5
MAX_RESEARCH_DAYS = 365 * 8
HTTP_TIMEOUT_SECONDS = 30.0

OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"
OPEN_METEO_HISTORICAL_FORECAST = "https://historical-forecast-api.open-meteo.com/v1/forecast"
METNO_FORECAST = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
NASA_POWER_DAILY = "https://power.larc.nasa.gov/api/temporal/daily/point"
NOAA_ACTIVE_ALERTS = "https://api.weather.gov/alerts/active"
NHC_CURRENT_STORMS = "https://www.nhc.noaa.gov/CurrentStorms.json"

USER_AGENT = "VedicWeatherAI/0.1 (research platform; contact: local)"
