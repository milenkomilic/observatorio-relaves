---
name: doc-viva
description: Mantener la documentación viva sincronizada con el código, actualizando diagramas Mermaid, CHANGELOG.md, la bitácora diaria y las referencias cruzadas. Usar al cerrar una tarea o tras cualquier cambio de arquitectura, flujo o estructura.
---

# Skill: doc-viva

## Pasos
1. **Diagramas:** si el cambio afecta los contenedores, puertos, redes, volúmenes o flujos:
   - Editar **solo** el archivo fuente en `docs/arquitectura/diagramas/NN-nombre.mmd`. Nunca se edita el bloque mermaid dentro de un `.md`, porque se sobrescribe.
   - Ejecutar `python tools/diagramas/sync.py` (copia los `.mmd` a los `.md`).
   - Ejecutar `node tools/diagramas/check.mjs`, que valida con el parser oficial de Mermaid (la primera vez: `cd tools/diagramas && npm install`). Debe salir todo `OK`.
   - Si aparece un componente nuevo, agregarlo al glosario de `docs/arquitectura/diagrama-fisico.md` §1, con nombre en español, servicio compose y tecnología.
   - Los diagramas describen **lo que existe o está decidido**; lo futuro se marca como `planificado`.
2. **CHANGELOG.md:** agregar la entrada bajo `## [Sin publicar]` en la categoría que corresponda (Agregado, Cambiado, Corregido, Eliminado, Seguridad), citando el id de la tarjeta.
3. **Bitácora:** en `docs/bitacora/YYYY-MM-DD.md` (crearla si no existe), registrar las tarjetas trabajadas, las decisiones, los problemas encontrados y los próximos pasos. Ser breve y factual.
4. **Referencias cruzadas:** si cambió algo descrito en `CLAUDE.md`, `PROYECTO_BASE.md`, `RESUMEN.md` o `README.md` (estructura, comandos, stack), actualizarlo.
5. **Trampas de sintaxis Mermaid conocidas:**
   - En `sequenceDiagram`, un `;` dentro de un mensaje lo corta: usar comas.
   - En `flowchart`, las etiquetas con `(`, `)`, `:` u otros símbolos van entre comillas, y los ids no llevan espacios.
   - Ante la duda, se ejecuta `check.mjs`; no se adivina.

## Principio
La documentación se actualiza **en el mismo commit** que el cambio que describe. Si hay diferencias entre el código y los documentos, se considera un bug.
