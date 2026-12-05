"""Local kanban server (stdlib only): serves the board and persists card moves to kanban.json.

Usage:
    python kanban/server.py            # http://127.0.0.1:8765
    python kanban/server.py --port 9000

Endpoints:
    GET  /                 -> index.html
    GET  /api/board        -> {"etag": str, "board": {...}}
    POST /api/move         -> body {"id", "a", "nota", "etag"}; records the move as made by the user

Every write is validated with validate.py and written atomically. The etag (sha256 of the file)
prevents overwriting changes made elsewhere (e.g. by Claude editing kanban.json): on mismatch the
server answers 409 and the board reloads.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import tempfile
import threading
from datetime import date
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import importlib  # noqa: E402

import validate as _validate_module  # noqa: E402
from validate import COLUMNS  # noqa: E402

_VALIDATE_FILE = Path(_validate_module.__file__)
_validate_mtime = _VALIDATE_FILE.stat().st_mtime


def validate(board):  # type: ignore[no-untyped-def]
    """Run the validator, reloading validate.py first if it changed (rules edited while the server runs)."""
    global _validate_mtime
    mtime = _VALIDATE_FILE.stat().st_mtime
    if mtime != _validate_mtime:
        importlib.reload(_validate_module)
        _validate_mtime = mtime
    return _validate_module.validate(board)

BASE_DIR = Path(__file__).parent
BOARD_PATH = BASE_DIR / "kanban.json"
INDEX_PATH = BASE_DIR / "index.html"
MAX_BODY_BYTES = 10_000
WRITE_LOCK = threading.Lock()


def read_board() -> tuple[dict, str]:
    raw = BOARD_PATH.read_bytes()
    return json.loads(raw.decode("utf-8")), hashlib.sha256(raw).hexdigest()


def write_board(board: dict) -> str:
    payload = (json.dumps(board, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    fd, tmp = tempfile.mkstemp(dir=BASE_DIR, prefix=".kanban-", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(payload)
        os.replace(tmp, BOARD_PATH)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise
    return hashlib.sha256(payload).hexdigest()


def apply_move(board: dict, card_id: str, target: str, note: str) -> None:
    """Mutate board in place. Raises ValueError with a user-facing message."""
    if target not in COLUMNS:
        raise ValueError(f"Columna inválida: {target}")
    card = next((c for c in board.get("tarjetas", []) if c.get("id") == card_id), None)
    if card is None:
        raise ValueError(f"No existe la tarjeta {card_id}")
    if card["columna"] == target:
        raise ValueError(f"{card_id} ya está en esa columna")
    today = date.today().isoformat()
    entry = {"fecha": today, "de": card["columna"], "a": target, "por": "usuario"}
    if note.strip():
        entry["nota"] = note.strip()[:500]
    card["historial"].append(entry)
    card["columna"] = target
    card["actualizada"] = today
    board["meta"]["actualizado"] = today


class Handler(BaseHTTPRequestHandler):
    server_version = "KanbanLocal/1.0"

    # --- security: only same-origin requests from localhost --------------------------------------
    def _allowed_hosts(self) -> set[str]:
        port = self.server.server_address[1]
        return {f"127.0.0.1:{port}", f"localhost:{port}"}

    def _host_ok(self) -> bool:
        return self.headers.get("Host", "") in self._allowed_hosts()

    def _origin_ok(self) -> bool:
        origin = self.headers.get("Origin")
        return origin is None or origin.removeprefix("http://") in self._allowed_hosts()

    # --- helpers --------------------------------------------------------------------------------
    def _send(self, status: int, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, status: int, data: object) -> None:
        self._send(status, json.dumps(data, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def log_message(self, fmt: str, *args: object) -> None:  # quieter console
        if not self.path.startswith("/api/board"):
            super().log_message(fmt, *args)

    # --- routes ---------------------------------------------------------------------------------
    def do_GET(self) -> None:  # noqa: N802
        if not self._host_ok():
            return self._json(HTTPStatus.FORBIDDEN, {"error": "Host no permitido"})
        path = self.path.split("?", 1)[0]
        if path in ("/", "/index.html"):
            return self._send(HTTPStatus.OK, INDEX_PATH.read_bytes(), "text/html; charset=utf-8")
        if path == "/api/board":
            try:
                board, etag = read_board()
            except (OSError, json.JSONDecodeError) as exc:
                return self._json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": f"No se pudo leer kanban.json: {exc}"})
            return self._json(HTTPStatus.OK, {"etag": etag, "board": board})
        return self._json(HTTPStatus.NOT_FOUND, {"error": "No encontrado"})

    def do_POST(self) -> None:  # noqa: N802
        if not (self._host_ok() and self._origin_ok()):
            return self._json(HTTPStatus.FORBIDDEN, {"error": "Origen no permitido"})
        if self.path != "/api/move":
            return self._json(HTTPStatus.NOT_FOUND, {"error": "No encontrado"})
        if not self.headers.get("Content-Type", "").startswith("application/json"):
            return self._json(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, {"error": "Se requiere application/json"})
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY_BYTES:
            return self._json(HTTPStatus.BAD_REQUEST, {"error": "Cuerpo vacío o demasiado grande"})
        try:
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            card_id, target = str(body["id"]), str(body["a"])
            note, client_etag = str(body.get("nota", "")), str(body.get("etag", ""))
        except (ValueError, KeyError, UnicodeDecodeError):
            return self._json(HTTPStatus.BAD_REQUEST, {"error": "JSON inválido: se esperan id, a, etag"})

        with WRITE_LOCK:
            board, etag = read_board()
            if client_etag != etag:
                return self._json(HTTPStatus.CONFLICT, {"error": "El tablero cambió en disco; se recargó. Repite el movimiento."})
            try:
                apply_move(board, card_id, target, note)
            except ValueError as exc:
                return self._json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            errors = validate(board)
            if errors:
                return self._json(HTTPStatus.UNPROCESSABLE_ENTITY, {"error": "Movimiento rechazado por el validador", "detalles": errors})
            new_etag = write_board(board)
        return self._json(HTTPStatus.OK, {"etag": new_etag, "board": board})


def main() -> None:
    parser = argparse.ArgumentParser(description="Servidor local del kanban")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    httpd = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Kanban en http://127.0.0.1:{args.port}  (Ctrl+C para detener)")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
