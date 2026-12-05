"""Download the public sources and build the map data in site/data/.

Sources (all public, see docs/fuentes/):
- Sernageomin, Catastro de Depósitos de Relaves 2026 (ArcGIS service used by sernageomin.cl/catastro-relaves.html)
- Sernageomin, geochemistry of tailings (same service)
- USGS earthquake catalog (FDSN event web service)

Usage: python -m scripts.build_data            (uses cached raw files in data/raw/ when present)
       python -m scripts.build_data --refresh  (downloads again, politely)
"""

import argparse
import json
import math
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
OUT = ROOT / "site" / "data"
USER_AGENT = "observatorio-relaves/0.1 (personal research; non-commercial)"
ARCGIS = "https://services1.arcgis.com/OyjvVdFTl5hfSdX3/arcgis/rest/services/Catastro_Relaves_Dashboard/FeatureServer"
USGS = "https://earthquake.usgs.gov/fdsnws/event/1/query"
PAUSE_SECONDS = 3

GEOCHEM_MAX_KM = 1.0
ARSENIC_IMPLAUSIBLE_PPM = 100_000  # 10% of the sample by weight: almost surely a unit or typing error
NATURAL_PERSON_RUT_LIMIT = 50_000_000  # Chilean RUTs below this belong to natural persons, not companies


@dataclass(frozen=True)
class GeoPoint:
    lat: float
    lon: float
    props: dict[str, Any]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    rad = math.pi / 180
    a = math.sin((lat2 - lat1) * rad / 2) ** 2 + math.cos(lat1 * rad) * math.cos(lat2 * rad) * math.sin(
        (lon2 - lon1) * rad / 2
    ) ** 2
    return 12742 * math.asin(math.sqrt(a))


def nearest_within(points: list[GeoPoint], lat: float, lon: float, max_km: float) -> GeoPoint | None:
    best: GeoPoint | None = None
    best_km = max_km
    for p in points:
        if abs(p.lat - lat) > 0.1 or abs(p.lon - lon) > 0.1:  # cheap pre-filter (~11 km)
            continue
        km = haversine_km(lat, lon, p.lat, p.lon)
        if km <= best_km:
            best, best_km = p, km
    return best


def count_quakes(quakes: list[tuple[float, float, float]], lat: float, lon: float, radius_km: float, min_mag: float) -> int:
    return sum(1 for qlat, qlon, mag in quakes if mag >= min_mag and haversine_km(lat, lon, qlat, qlon) <= radius_km)


def quality_flags(record: dict[str, Any]) -> list[str]:
    flags = []
    arsenic = record.get("as_ppm")
    if arsenic is not None and arsenic >= ARSENIC_IMPLAUSIBLE_PPM:
        flags.append("arsenico_atipico")
    return flags


def parse_arcgis_date(value: int | str | None) -> str | None:
    """The catalog stores dates as ISO text; ArcGIS may also return epoch milliseconds."""
    if isinstance(value, int):
        return datetime.fromtimestamp(value / 1000, tz=UTC).date().isoformat()
    if isinstance(value, str):
        try:
            return datetime.strptime(value[:10], "%Y-%m-%d").date().isoformat()
        except ValueError:
            return None
    return None


def _number(value: Any) -> float | None:
    try:
        return None if value in (None, "") else float(value)
    except (TypeError, ValueError):
        return None


def _is_natural_person(rut: Any) -> bool:
    digits = "".join(ch for ch in str(rut or "").split("-")[0] if ch.isdigit())
    return bool(digits) and int(digits) < NATURAL_PERSON_RUT_LIMIT


def _get(url: str, params: dict[str, str], cache: Path, refresh: bool) -> bytes:
    if cache.exists() and not refresh:
        return cache.read_bytes()
    request = urllib.request.Request(f"{url}?{urllib.parse.urlencode(params)}", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=120) as response:  # noqa: S310 (fixed public hosts)
        body: bytes = response.read()
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_bytes(body)
    time.sleep(PAUSE_SECONDS)
    return body


def _arcgis_layer(layer: int, cache: str, refresh: bool, fields: str = "*") -> list[dict[str, Any]]:
    params = {"where": "1=1", "outFields": fields, "outSR": "4326", "f": "geojson", "geometryPrecision": "6"}
    features: list[dict[str, Any]] = []
    offset = 0
    while True:
        page = json.loads(
            _get(f"{ARCGIS}/{layer}/query", {**params, "resultOffset": str(offset)}, RAW / f"{cache}_{offset}.geojson", refresh)
        )
        features += page.get("features", [])
        if not page.get("properties", {}).get("exceededTransferLimit") and not page.get("exceededTransferLimit"):
            return features
        offset = len(features)


def build(refresh: bool) -> dict[str, Any]:
    points = _arcgis_layer(30, "relaves_puntos", refresh)
    polygons = _arcgis_layer(31, "relaves_poligonos", refresh, fields="ID,ESTADO_INSTALACION_2026")
    geochem = _arcgis_layer(2, "geoquimica", refresh)
    quake_csv = _get(
        USGS,
        {
            "format": "geojson",
            "minlatitude": "-56",
            "maxlatitude": "-17",
            "minlongitude": "-77",
            "maxlongitude": "-66",
            "starttime": "2000-01-01",
            "minmagnitude": "5",
            "orderby": "time",
        },
        RAW / "sismos_usgs_m5.geojson",
        refresh,
    )
    quakes_geo = json.loads(quake_csv)["features"]
    quakes = [(q["geometry"]["coordinates"][1], q["geometry"]["coordinates"][0], q["properties"]["mag"]) for q in quakes_geo]
    samples = [
        GeoPoint(g["geometry"]["coordinates"][1], g["geometry"]["coordinates"][0], g["properties"])
        for g in geochem
        if g.get("geometry")
    ]

    records = []
    for f in points:
        p = f["properties"]
        lon, lat = f["geometry"]["coordinates"]
        sample = nearest_within(samples, lat, lon, GEOCHEM_MAX_KM)
        person = _is_natural_person(p.get("RUT_EMPRESA_O_PRODUCTOR_MINERO"))
        record: dict[str, Any] = {
            "id": p["ID"],
            "nombre": p.get("NOMBRE_INSTALACION") or "Sin nombre",
            "empresa": "Productor minero (persona natural)" if person else (p.get("NOMBRE_EMPRESA_O_PRODUCTOR_MINE") or ""),
            "faena": p.get("NOMBRE_FAENA") or "",
            "tipo": p.get("TIPO_DEPOSITO") or "",
            "recurso": p.get("RECURSO") or "",
            "mineria": p.get("TIPO_MINERIA") or "",
            "estado": p.get("ESTADO_INSTALACION_2026") or "SIN DATO",
            "muro": p.get("METODO_CONSTRUCTIVO_MURO") or "SIN DATO",
            "region": p.get("REGION") or "",
            "comuna": p.get("COMUNA") or "",
            "tonelaje": _number(p.get("TONELAJE_AUTORIZADO")),
            "volumen": _number(p.get("VOL_AUTORIZADO")),
            "resolucion": p.get("RES_APRUEBA") or "",
            "fecha_resolucion": parse_arcgis_date(p.get("FECHA_RES_APRUEBA")),
            "as_ppm": _number(sample.props.get("CON_AS")) if sample else None,
            "hg_ppm": _number(sample.props.get("CON_HG")) if sample else None,
            "pb_ppm": _number(sample.props.get("CON_PB")) if sample else None,
            "cu_ppm": _number(sample.props.get("CON_CU")) if sample else None,
            "geoq_km": round(haversine_km(lat, lon, sample.lat, sample.lon), 2) if sample else None,
            "sismos_m5_50km": count_quakes(quakes, lat, lon, radius_km=50, min_mag=5),
            "sismos_m7_150km": count_quakes(quakes, lat, lon, radius_km=150, min_mag=7),
        }
        record["flags"] = quality_flags(record)
        records.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]}, "properties": record})

    poly_features = [
        {
            "type": "Feature",
            "geometry": f["geometry"],
            "properties": {"id": f["properties"]["ID"], "estado": f["properties"].get("ESTADO_INSTALACION_2026") or "SIN DATO"},
        }
        for f in polygons
        if f.get("geometry")
    ]
    quake_features = [
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": q["geometry"]["coordinates"][:2]},
            "properties": {
                "mag": q["properties"]["mag"],
                "fecha": datetime.fromtimestamp(q["properties"]["time"] / 1000, tz=UTC).date().isoformat(),
                "lugar": q["properties"].get("place") or "",
            },
        }
        for q in quakes_geo
    ]
    meta = {
        "generado": datetime.now(UTC).date().isoformat(),
        "depositos": len(records),
        "poligonos": len(poly_features),
        "muestras_geoquimicas": len(samples),
        "sismos_m5": len(quake_features),
        "fuentes": [
            {"nombre": "Catastro de Depósitos de Relaves 2026, Sernageomin", "url": "https://www.sernageomin.cl/catastro-relaves.html"},
            {"nombre": "Geoquímica de depósitos de relaves, Sernageomin", "url": "https://www.sernageomin.cl/catastro-relaves.html"},
            {"nombre": "Catálogo de sismos, USGS", "url": "https://earthquake.usgs.gov/fdsnws/event/1/"},
        ],
    }
    OUT.mkdir(parents=True, exist_ok=True)
    for name, data in (
        ("relaves.geojson", {"type": "FeatureCollection", "features": records}),
        ("poligonos.geojson", {"type": "FeatureCollection", "features": poly_features}),
        ("sismos.geojson", {"type": "FeatureCollection", "features": quake_features}),
        ("meta.json", meta),
    ):
        (OUT / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return meta


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh", action="store_true")
    print(json.dumps(build(parser.parse_args().refresh), ensure_ascii=False, indent=1))
