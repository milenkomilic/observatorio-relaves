---
name: kanban
description: Crear, mover o actualizar tarjetas del tablero del proyecto en kanban/kanban.json. Usar siempre que se inicie, termine, bloquee o agregue una tarea, o cuando el usuario pida ver o mover el backlog.
---

# Skill: kanban

`kanban/kanban.json` es la **fuente de verdad** del trabajo.
- El **usuario** mueve tarjetas desde el tablero (`python kanban/server.py` → http://127.0.0.1:8765). Cada movimiento se guarda de inmediato con `"por": "usuario"`.
- La **IA** edita el JSON directamente con estas reglas.

## Reglas
1. **Releer siempre antes de editar:** el usuario puede haber movido tarjetas desde el tablero hace segundos. Se lee `kanban/kanban.json` justo antes de cada edición y nunca se edita desde una copia vieja en memoria.
2. **Revisión humana:** la IA puede mover tarjetas hasta `en-revision`. Un movimiento a `hecho` puede ser:
   - De `"por": "usuario"`, cuando el usuario lo pidió explícitamente ("T-005 listo", "mueve T-005 a hecho").
   - De `"por": "ia"`, solo si el usuario dio permiso general (2026-12-05) **y** cada criterio de aceptación tiene una prueba ejecutada en la sesión. El último movimiento debe llevar `"evidencia"` con el comando, el resultado y las rutas. Sin `evidencia`, el validador lo rechaza.
   - Si un criterio no tiene prueba, la tarjeta queda en `en-revision`.
3. **WIP:** no se superan `meta.wip_en_progreso` tarjetas en `en-progreso`. Si hay que iniciar otra, se pregunta cuál se pausa.
4. **Dependencias:** no se mueve a `en-progreso` una tarjeta cuyo `depende_de` tenga tarjetas que no estén en `hecho`. Antes se avisa al usuario.
5. **Ids:** al crear una tarjeta se usa el siguiente `T-NNN` libre (máximo existente + 1). Nunca se reutilizan ids.
6. **Cambios pedidos por el usuario** sobre una tarjeta en revisión: se registra `en-revision → en-progreso` con `"por": "usuario"` y una nota con lo que pidió. Al terminar se registra `en-progreso → en-revision` con `"por": "ia"`.

## Pasos
1. Leer `kanban/kanban.json` completo.
2. Aplicar el cambio con Edit, de forma mínima y localizada:
   - **Mover:** cambiar `columna`, agregar una entrada al final de `historial` (`{"fecha","de","a","por","nota"}`, donde `de` es la columna anterior) y actualizar `actualizada`.
   - **Crear:** completar todos los campos (`id, titulo, descripcion, columna, tipo, prioridad, fase, estimacion, refs, criterios, depende_de, creada, actualizada, historial`). El historial inicial lleva `"de": null`.
   - En todos los casos, actualizar `meta.actualizado`.
   - Para varios movimientos a la vez se puede usar Python: `from server import read_board, write_board, apply_move` (con `kanban/` en `sys.path`). `apply_move` registra `por: usuario`; si el actor es la IA, hay que cambiarlo a `"ia"`.
3. El hook PostToolUse ejecuta `kanban/validate.py` tras cada Edit/Write. Si reporta errores, corregirlos antes de seguir. Para validar a mano: `python kanban/validate.py`.
4. Informar al usuario en una línea qué tarjeta cambió y a qué columna. Si el tablero está abierto, se actualiza solo en unos 3 segundos.

## Valores válidos
- `columna`: backlog · por-hacer · en-progreso · en-revision · hecho
- `tipo`: investigacion · spike · infra · feature · test · docs · proceso
- `prioridad`: Must · Should · Could · Wont
- `estimacion`: S · M · L · XL
- `por`: ia · usuario
