# 0001: Sitio estático con MapLibre y datos precalculados

- **Estado:** Propuesta (2026-12-05)

> **Resumen:** el observatorio es un sitio estático. Un script de Python descarga y cruza los datos una vez y genera archivos GeoJSON. El navegador los muestra con MapLibre GL sobre relieve 3D. No hay servidor, API ni base de datos.

## Contexto
El proyecto anterior construyó infraestructura (Docker, base de datos, API) antes de saber si había valor. Aquí son 839 depósitos y unos pocos miles de puntos: caben de sobra en archivos de menos de 3 MB.

## Decisión
- **Datos:** `scripts/build_data.py` produce `site/data/*.geojson` y `meta.json`. Las descargas crudas quedan en caché en `data/raw/`, que no se versiona.
- **Mapa:** MapLibre GL JS 4.7.1 (código abierto), relieve AWS Terrain Tiles, imagen Sentinel-2 cloudless de EOX y capas vectoriales de OpenFreeMap. Ninguna exige clave.
- **Sin framework:** HTML, CSS y JavaScript simples.

## Consecuencias
- **Positivas:** se puede publicar en cualquier hosting estático, es fácil de entender y cuesta cero.
- **Negativas:** si los datos crecen mucho (por ejemplo, series satelitales) habrá que teselarlos.
- **Detalle técnico:** con el relieve exagerado, la cámara podía quedar bajo el terreno en depósitos sobre los 3.000 m. Por eso la exageración baja a 1× al acercarse.
