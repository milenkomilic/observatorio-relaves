"""Validate kanban/kanban.json (stdlib only).

Usage:
    python kanban/validate.py [path]   # validate a file (default: kanban/kanban.json)
    python kanban/validate.py --hook   # Claude Code PostToolUse hook: reads tool payload from stdin

Exit codes: 0 = valid (or not a kanban file in hook mode), 1 = invalid (CLI), 2 = invalid (hook,
so Claude Code feeds stderr back to the model).
"""

from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path

DEFAULT_PATH = Path(__file__).with_name("kanban.json")

COLUMNS = ["backlog", "por-hacer", "en-progreso", "en-revision", "hecho"]
TYPES = {"investigacion", "spike", "infra", "feature", "test", "docs", "proceso"}
PRIORITIES = {"Must", "Should", "Could", "Wont"}
ESTIMATES = {"S", "M", "L", "XL"}
ACTORS = {"ia", "usuario"}
CARD_ID = re.compile(r"^T-\d{3}$")
REQUIRED_CARD_FIELDS = {
    "id": str,
    "titulo": str,
    "descripcion": str,
    "columna": str,
    "tipo": str,
    "prioridad": str,
    "fase": str,
    "estimacion": str,
    "refs": list,
    "criterios": list,
    "depende_de": list,
    "creada": str,
    "actualizada": str,
    "historial": list,
}


def _parse_date(value: object) -> date | None:
    if not isinstance(value, str):
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def validate(data: object) -> list[str]:
    errors: list[str] = []
    if not isinstance(data, dict):
        return ["La raíz debe ser un objeto JSON."]

    meta = data.get("meta")
    if not isinstance(meta, dict):
        errors.append("Falta 'meta' (objeto).")
        meta = {}
    if _parse_date(meta.get("actualizado")) is None:
        errors.append("meta.actualizado debe ser una fecha ISO (YYYY-MM-DD).")
    wip_limit = meta.get("wip_en_progreso", 2)
    if not isinstance(wip_limit, int) or wip_limit < 1:
        errors.append("meta.wip_en_progreso debe ser un entero >= 1.")
        wip_limit = 2

    columns = data.get("columnas")
    if not isinstance(columns, list) or [c.get("id") for c in columns if isinstance(c, dict)] != COLUMNS:
        errors.append(f"'columnas' debe contener exactamente, en orden, los ids: {COLUMNS}.")

    cards = data.get("tarjetas")
    if not isinstance(cards, list):
        return errors + ["Falta 'tarjetas' (lista)."]

    ids = [c.get("id") for c in cards if isinstance(c, dict)]
    known_ids = set(ids)
    for dup in sorted({i for i in ids if ids.count(i) > 1}):
        errors.append(f"Id duplicado: {dup}.")

    in_progress = 0
    for index, card in enumerate(cards):
        where = card.get("id", f"tarjetas[{index}]") if isinstance(card, dict) else f"tarjetas[{index}]"
        if not isinstance(card, dict):
            errors.append(f"{where}: debe ser un objeto.")
            continue

        missing = [k for k, t in REQUIRED_CARD_FIELDS.items() if not isinstance(card.get(k), t)]
        if missing:
            errors.append(f"{where}: campos faltantes o de tipo incorrecto: {', '.join(missing)}.")
            continue

        if not CARD_ID.match(card["id"]):
            errors.append(f"{where}: id debe tener formato T-NNN.")
        if not card["titulo"].strip():
            errors.append(f"{where}: titulo vacío.")
        if card["columna"] not in COLUMNS:
            errors.append(f"{where}: columna inválida '{card['columna']}'.")
        if card["tipo"] not in TYPES:
            errors.append(f"{where}: tipo inválido '{card['tipo']}' (válidos: {sorted(TYPES)}).")
        if card["prioridad"] not in PRIORITIES:
            errors.append(f"{where}: prioridad inválida '{card['prioridad']}'.")
        if card["estimacion"] not in ESTIMATES:
            errors.append(f"{where}: estimacion inválida '{card['estimacion']}'.")
        if not all(isinstance(c, str) and c.strip() for c in card["criterios"]):
            errors.append(f"{where}: criterios debe ser una lista de textos no vacíos.")
        for dep in card["depende_de"]:
            if dep not in known_ids:
                errors.append(f"{where}: depende_de referencia una tarjeta inexistente '{dep}'.")
            elif dep == card["id"]:
                errors.append(f"{where}: no puede depender de sí misma.")

        created, updated = _parse_date(card["creada"]), _parse_date(card["actualizada"])
        if created is None or updated is None:
            errors.append(f"{where}: creada/actualizada deben ser fechas ISO.")
        elif updated < created:
            errors.append(f"{where}: actualizada es anterior a creada.")

        history = card["historial"]
        if not history:
            errors.append(f"{where}: historial no puede estar vacío.")
            continue
        for h_index, entry in enumerate(history):
            h_where = f"{where}.historial[{h_index}]"
            if not isinstance(entry, dict):
                errors.append(f"{h_where}: debe ser un objeto.")
                continue
            if _parse_date(entry.get("fecha")) is None:
                errors.append(f"{h_where}: fecha inválida.")
            if entry.get("a") not in COLUMNS:
                errors.append(f"{h_where}: 'a' debe ser una columna válida.")
            if entry.get("de") is not None and entry.get("de") not in COLUMNS:
                errors.append(f"{h_where}: 'de' debe ser una columna válida o null.")
            if entry.get("por") not in ACTORS:
                errors.append(f"{h_where}: 'por' debe ser 'ia' o 'usuario'.")
            if h_index > 0 and isinstance(history[h_index - 1], dict) and entry.get("de") != history[h_index - 1].get("a"):
                errors.append(f"{h_where}: 'de' no coincide con el 'a' del movimiento anterior.")

        last = history[-1] if isinstance(history[-1], dict) else {}
        if last.get("a") != card["columna"]:
            errors.append(f"{where}: el último movimiento del historial no termina en la columna actual.")
        if card["columna"] == "hecho" and last.get("por") == "ia":
            evidencia = last.get("evidencia")
            if not isinstance(evidencia, str) or not evidencia.strip():
                errors.append(f"{where}: un movimiento a 'hecho' hecho por la IA exige 'evidencia' (comando, resultado y rutas).")
        elif card["columna"] == "hecho" and last.get("por") != "usuario":
            errors.append(f"{where}: solo el usuario o la IA con 'evidencia' pueden mover una tarjeta a 'hecho'.")
        if card["columna"] == "en-progreso":
            in_progress += 1

    if in_progress > wip_limit:
        errors.append(f"Límite WIP excedido: {in_progress} tarjetas en 'en-progreso' (máximo {wip_limit}).")
    return errors


def _load(path: Path) -> object:
    with path.open(encoding="utf-8") as fh:
        return json.load(fh)


def main(argv: list[str]) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")

    hook_mode = "--hook" in argv
    if hook_mode:
        try:
            payload = json.loads(sys.stdin.read() or "{}")
        except json.JSONDecodeError:
            return 0
        file_path = str(payload.get("tool_input", {}).get("file_path", ""))
        if not file_path.replace("\\", "/").endswith("kanban/kanban.json"):
            return 0
        path = Path(file_path)
    else:
        args = [a for a in argv if not a.startswith("--")]
        path = Path(args[0]) if args else DEFAULT_PATH

    try:
        errors = validate(_load(path))
    except (OSError, json.JSONDecodeError) as exc:
        errors = [f"No se pudo leer {path}: {exc}"]

    if errors:
        print(f"kanban.json INVÁLIDO ({len(errors)} errores):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 2 if hook_mode else 1
    if not hook_mode:
        print(f"kanban.json válido: {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
