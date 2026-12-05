---
name: tdd
description: Implementar lógica con desarrollo guiado por pruebas (rojo → verde → refactor), aumentado con IA. Usar para cualquier código de dominio, parsers, conectores, API o clasificadores.
---

# Skill: tdd

## Ciclo
1. **Entender:** leer la tarjeta (criterios de aceptación) y los ADR relevantes. Si los criterios no son verificables, se pide aclaración.
2. **Rojo:** escribir primero el test que expresa el criterio y ejecutarlo para **confirmar que falla por la razón correcta**. Mostrar la salida.
3. **Verde:** escribir el código mínimo para que pase y ejecutar toda la suite relevante.
4. **Refactor:** limpiar sin cambiar el comportamiento y volver a ejecutar los tests.
5. Repetir por cada criterio. Los commits son pequeños (`test:` y `feat:`).

## Reglas del proyecto
- **Parsers de fuentes:** se usan *golden files*, es decir, snapshots reales en `tests/fixtures/<fuente>/` con la salida esperada versionada. Un cambio de formato de la fuente debe romper un test, no corromper datos.
- **Contratos de datos:** cada esquema Silver/Gold tiene tests de nulos, rangos, unicidad y tipos.
- **Base de datos:** las pruebas de integración usan Testcontainers (Postgres real) y no mocks de SQL.
- **IA/LLM:** no se testea texto exacto. Se usan evals con un set dorado (fidelidad, citas correctas, rechazo sin evidencia) y los tests unitarios usan un cliente LLM falso.
- **Seguridad:** incluir casos negativos (entradas maliciosas, prompt injection en documentos, acceso entre tenants).
- No modificar un test para "hacerlo pasar" sin explicar por qué el test estaba mal.
- Nunca reportar "tests en verde" sin haberlos ejecutado y mostrado la salida.

## Comandos (cuando exista el código)
- Python: `pytest -q`, `ruff check .`, `mypy .`
- Web: `npm test`, `npx playwright test`
