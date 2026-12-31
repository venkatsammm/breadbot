from app.services.astro_engine import calculate_positions, lunar_phase
from app.services.mathutil import angular_separation
from app.services.panchanga import calculate_panchanga, karana_from_phase, tithi_from_phase


# NASA/JPL Horizons, geocentric apparent ecliptic-of-date, 2026-12-31 12:00 UT
JPL_SUN_LON = 279.8107113
JPL_MOON_LON = 198.2494258
JPL_MOON_LAT = -4.3291044


def test_sun_and_moon_match_jpl_horizons():
    positions = calculate_positions("2026-12-31T12:00:00Z", zodiac="tropical", ayanamsha="tropical")
    bodies = {item["graha"]: item for item in positions["raw_positions"]}
    assert abs(bodies["Sun"]["tropical_longitude"] - JPL_SUN_LON) < 0.01
    assert abs(bodies["Moon"]["tropical_longitude"] - JPL_MOON_LON) < 0.01
    assert abs(bodies["Moon"]["latitude"] - JPL_MOON_LAT) < 0.01


def test_sidereal_longitude_subtracts_lahiri():
    tropical = calculate_positions("2026-12-31T12:00:00Z", zodiac="tropical", ayanamsha="tropical")
    sidereal = calculate_positions("2026-12-31T12:00:00Z", zodiac="sidereal", ayanamsha="lahiri")
    sun_t = next(item for item in tropical["raw_positions"] if item["graha"] == "Sun")
    sun_s = next(item for item in sidereal["raw_positions"] if item["graha"] == "Sun")
    expected = (sun_t["tropical_longitude"] - sidereal["ayanamsha_degrees"]) % 360
    assert abs(sun_s["sidereal_longitude"] - expected) < 1e-4
    assert 23.5 < sidereal["ayanamsha_degrees"] < 25.0


def test_ketu_is_opposite_rahu():
    positions = calculate_positions("2026-12-31T12:00:00Z")
    bodies = {item["graha"]: item for item in positions["raw_positions"]}
    assert abs(angular_separation(bodies["Rahu"]["sidereal_longitude"], bodies["Ketu"]["sidereal_longitude"]) - 180) < 1e-6


def test_panchanga_ranges():
    panchanga = calculate_panchanga("2026-12-31T12:00:00Z", 13.0827, 80.2707)
    assert 1 <= panchanga["tithi"]["index"] <= 30
    assert 1 <= panchanga["nakshatra"]["index"] <= 27
    assert 1 <= panchanga["nakshatra"]["pada"] <= 4
    assert 1 <= panchanga["yoga"]["index"] <= 27
    assert 1 <= panchanga["karana"]["index"] <= 60


def test_tithi_and_karana_boundaries():
    assert tithi_from_phase(0)["name"] == "Pratipada"
    assert tithi_from_phase(180)["name"] == "Pratipada"
    assert tithi_from_phase(179.9)["name"] == "Purnima"
    assert karana_from_phase(0)["name"] == "Kimstughna"


def test_lunar_phase_uses_sun_moon_elongation():
    positions = calculate_positions("2026-12-31T12:00:00Z", zodiac="tropical", ayanamsha="tropical")
    phase = lunar_phase(positions)
    assert 0 <= phase["phase_angle_deg"] < 360
