from scripts.build_data import (
    GeoPoint,
    count_quakes,
    haversine_km,
    nearest_within,
    parse_arcgis_date,
    quality_flags,
)


def test_haversine_known_distance() -> None:
    # Santiago (Plaza de Armas) to Valparaíso: about 100 km in a straight line.
    assert 95 < haversine_km(-33.4378, -70.6504, -33.0458, -71.6197) < 105


def test_nearest_within_returns_closest_only_inside_radius() -> None:
    samples = [GeoPoint(-30.0, -71.0, {"id": "a"}), GeoPoint(-30.005, -71.0, {"id": "b"})]
    hit = nearest_within(samples, -30.004, -71.0, max_km=1.0)
    assert hit is not None and hit.props["id"] == "b"
    assert nearest_within(samples, -31.0, -71.0, max_km=1.0) is None


def test_count_quakes_by_radius_and_magnitude() -> None:
    quakes = [(-30.0, -71.0, 5.2), (-30.1, -71.0, 7.1), (-35.0, -71.0, 8.0)]
    assert count_quakes(quakes, -30.0, -71.0, radius_km=50, min_mag=5) == 2
    assert count_quakes(quakes, -30.0, -71.0, radius_km=50, min_mag=7) == 1


def test_quality_flags_mark_implausible_arsenic() -> None:
    assert quality_flags({"as_ppm": 603458.17}) == ["arsenico_atipico"]
    assert quality_flags({"as_ppm": 120.0}) == []
    assert quality_flags({"as_ppm": None}) == []


def test_parse_arcgis_date_accepts_iso_text_and_epoch_ms() -> None:
    assert parse_arcgis_date("2022-12-05") == "2022-12-05"
    assert parse_arcgis_date(1262304000000) == "2010-01-01"
    assert parse_arcgis_date("sin fecha") is None
    assert parse_arcgis_date(None) is None
