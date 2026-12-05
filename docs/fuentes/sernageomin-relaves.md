# Ficha de fuente: Catastro de Depósitos de Relaves 2026 (Sernageomin)

> **Resumen:** fuente principal. Público, descargable y con condiciones que permiten el uso educativo y de investigación citando a Sernageomin. Verificado con descarga real el 2026-12-05.

- **Organismo:** Servicio Nacional de Geología y Minería (Sernageomin)
- **Página:** https://www.sernageomin.cl/catastro-relaves.html
- **Conclusión:** Viable.

## 1. Acceso
| Tipo | URL | ¿Funciona? | Notas |
|---|---|---|---|
| Servicio ArcGIS (el que usa la página oficial) | `https://services1.arcgis.com/OyjvVdFTl5hfSdX3/arcgis/rest/services/Catastro_Relaves_Dashboard/FeatureServer` | Sí | Capa 30: 839 puntos. Capa 31: 839 polígonos (huellas). Capa 2: 2.131 muestras geoquímicas. Máximo 2.000 registros por consulta |
| Página oficial | ver arriba | Sí | Visor y descargas CSV y GeoJSON. Se actualiza cada octubre (según la página) |

## 2. Aspectos legales
- **Condiciones de uso** (https://www.sernageomin.cl/condiciones-de-uso/, leídas el 2026-12-05): los contenidos «podrán ser consultados, citados y utilizados con fines informativos, educativos, académicos y de investigación». Hay que identificar a Sernageomin como fuente, indicar modificaciones, no inducir a error y no usar su logo de forma que sugiera respaldo.
- **robots.txt** de `www.sernageomin.cl`: solo bloquea `/wp-admin/`.
- **Datos personales:** el catastro incluye el RUT y el nombre del titular. Cuando es una persona natural (124 casos), el sitio no muestra el nombre y nunca publica el RUT.
- **Pausas:** 3 s entre descargas, user-agent identificable.

## 3. Estructura (capa de puntos)
| Campo | Ejemplo | Notas |
|---|---|---|
| `ID` | `0030-2N` | Identificador del depósito; el de la geoquímica es otro |
| `ESTADO_INSTALACION_2026` | `ACTIVO` | ACTIVO 130, INACTIVO 331, ABANDONADO 348, EN CONSTRUCCION 17, ELIMINADO 11, EN REVISION 2 |
| `METODO_CONSTRUCTIVO_MURO` | `AGUAS ABAJO` | 178 vacíos |
| `TONELAJE_AUTORIZADO` | `4500000000` | 785 de 839 con dato. Unidad: toneladas (según el nombre del campo) |
| `VOL_AUTORIZADO` | `1606000000` | Unidad: m³ (verificar) |
| `RES_APRUEBA`, `FECHA_RES_APRUEBA` | `2282`, `2019-09-03` | Fecha en texto ISO |
| `LATITUD`, `LONGITUD` | | Todos los depósitos tienen coordenadas |

## 4. Calidad observada
- La geoquímica no comparte identificador con el catastro: se une por cercanía (muestra a 1 km o menos; 748 depósitos).
- Un valor de arsénico de 603.458 ppm (Taltal) es implausible (más de 60% del material). El sitio lo marca como atípico y no lo compara.

## 5. Riesgos
- El servicio ArcGIS puede cambiar de dirección sin aviso: la caché en `data/raw/` permite reconstruir el sitio.
