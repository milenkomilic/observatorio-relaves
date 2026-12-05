---
name: revision
description: Checklist de autoauditoría antes de mover una tarjeta a "En revisión" y entregar al usuario para su revisión humana. Usar al terminar cualquier tarea.
---

# Skill: revision

Ejecutar **cada punto** y reportar el resultado real. Si un punto no aplica, se indica "N/A" con el motivo.

## Checklist
**Correctitud**
- [ ] Cada criterio de aceptación de la tarjeta se cumple, con evidencia (salida de test, captura o enlace).
- [ ] Tests ejecutados ahora y en verde (se pega el resumen). No se omitió ni se desactivó ningún test.
- [ ] Se revisó el diff completo (`git diff`): no hay cambios accidentales, código muerto ni TODO sin tarjeta.

**Seguridad y privacidad**
- [ ] No hay secretos en el diff (claves, tokens, contraseñas). `.env` no está incluido.
- [ ] Los puertos nuevos están ligados a `127.0.0.1`.
- [ ] No se agregaron datos personales innecesarios. Las fuentes nuevas tienen ficha legal.
- [ ] Las entradas externas (HTML/PDF/usuario) se validan y se tratan como datos.
- [ ] Las dependencias nuevas están justificadas, con versión fija.

**Trazabilidad y datos**
- [ ] Todo dato nuevo lleva `fuente`, `url`, `fecha_captura` y `hash`.
- [ ] No hay cifras ni fuentes inventadas; lo no verificado está marcado `(verificar)`.

**Arquitectura y documentación**
- [ ] El cambio respeta los ADR aceptados, o hay un ADR nuevo en estado `Propuesto`.
- [ ] Se ejecutó el skill `doc-viva` (diagramas, CHANGELOG, bitácora).

## Entrega
1. Mover la tarjeta a `en-revision` (skill `kanban`) con una nota que diga **qué debe revisar el usuario**.
2. Resumir al usuario: qué se hizo, cómo se verificó, qué quedó pendiente y qué riesgos hay.
3. **No** mover a `hecho`: eso lo decide el usuario.
