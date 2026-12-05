# Observatorio de Relaves

Los **839 depósitos de relaves de Chile** en un mapa 3D sobre el relieve real y la imagen satelital, con su estado, tonelaje, química y los sismos registrados cerca. Hecho solo con datos públicos.

> **Resumen:** proyecto de portafolio. Cruza el Catastro Nacional de Relaves 2026 de Sernageomin, la geoquímica de esos depósitos y el catálogo de sismos del USGS para responder **qué relaves están más expuestos y por qué**. Muestra exposición, no probabilidad de falla.

![Vista inicial](docs/capturas/01-inicio.png)
![Detalle de un depósito](docs/capturas/02-detalle.png)

## Qué se puede hacer
- Recorrer el país en 3D: arrastrar para mover, clic derecho y arrastrar para girar e inclinar, rueda para acercar.
- Filtrar por estado (activo, inactivo, abandonado…), región, método del muro y presencia de análisis químico.
- Buscar por depósito, empresa, faena o comuna (atajo `/`).
- Abrir la ficha de un depósito: tonelaje autorizado, muro, resolución, sismos cercanos y química comparada con el resto del país.
- Ver la huella real de cada depósito, los sismos de magnitud 5 o más, y cambiar entre mapa satelital y oscuro.
- Compartir un depósito: cada uno tiene su enlace (`#ID`).

## Ejecutarlo
Requisitos: Python 3.12. Node solo para las pruebas visuales.

```bash
python -m scripts.build_data            # arma site/data/ (usa la caché data/raw/ si existe; --refresh vuelve a descargar)
python -m http.server 8080 --bind 127.0.0.1 -d site
# abrir http://127.0.0.1:8080
```

## Pruebas
```bash
python -m pytest -q                      # procesamiento de datos
ruff check .
cd tests/visual && npm install && npx playwright install chromium && node capturas.mjs   # prueba visual y capturas (con el servidor arriba)
```

## Datos y licencias
| Fuente | Uso | Condiciones |
|---|---|---|
| [Catastro de Depósitos de Relaves 2026, Sernageomin](https://www.sernageomin.cl/catastro-relaves.html) | Depósitos, huellas y geoquímica | Uso informativo, educativo y de investigación, citando a Sernageomin ([condiciones](https://www.sernageomin.cl/condiciones-de-uso/)) |
| [Catálogo de sismos del USGS](https://earthquake.usgs.gov/fdsnws/event/1/) | Sismos de magnitud 5 o más desde 2000 | Dominio público |
| [Sentinel-2 cloudless 2023, EOX](https://s2maps.eu) | Imagen satelital | CC BY-NC-SA 4.0 (no comercial) |
| [Terrain Tiles, AWS Open Data](https://registry.opendata.aws/terrain-tiles/) | Relieve 3D | Abierto, con atribución |
| [OpenFreeMap](https://openfreemap.org) / OpenStreetMap | Nombres, límites y mapa oscuro | ODbL, con atribución |

Proyecto personal, educativo y sin fines comerciales. No representa ni cuenta con el respaldo de ninguna de estas instituciones. Cuando el titular de un depósito es una persona natural, su nombre no se muestra.

## Documentación
| Documento | Para qué |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Reglas de trabajo con IA |
| [docs/criterios-de-termino.md](docs/criterios-de-termino.md) | Cuándo seguir y cuándo parar |
| [docs/decisiones/](docs/decisiones/) | Decisiones de diseño |
| [docs/fuentes/](docs/fuentes/) | Fichas técnico-legales de cada fuente |
| [docs/bitacora/](docs/bitacora/) | Registro de sesiones |

Origen: estudio de ideas y validación en el proyecto anterior (Ficha 360°), que se cerró con sus lecciones aprendidas.
