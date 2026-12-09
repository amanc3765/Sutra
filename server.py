#!/usr/bin/env python3
"""Simple local static HTTP server + local Notes JSON API for Sutra on http://127.0.0.1:8080.

Zero third-party dependencies — uses only the Python 3 standard library.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import sys
import threading
import time
from urllib.parse import unquote, urlsplit

HOST = "127.0.0.1"  # Localhost only; do not bind to 0.0.0.0 for local preview.
DEFAULT_PORT = 8080
CHUNK_SIZE = 65536
MAX_API_BODY_BYTES = 262_144  # 256 KiB cap for pasted notes
MAX_NOTE_TEXT_LEN = 50_000
MAX_NOTE_TITLE_LEN = 200
MAX_CATEGORY_LEN = 60
ROOT_DIR = Path(__file__).resolve().parent
ROOT_PREFIX = str(ROOT_DIR) + os.sep
NOTES_FILE = ROOT_DIR / "data" / "notes.json"

ALLOWED_PERIODS = frozenset({"ancient", "medieval", "modern", "post-modern", "unassigned"})
NOTE_ID_RE = re.compile(r"^note-[a-z0-9-]{4,64}$")
LOCAL_HOST_RE = re.compile(r"^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$", re.IGNORECASE)
LOCAL_ORIGIN_RE = re.compile(r"^http://(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$", re.IGNORECASE)

_NOTES_LOCK = threading.Lock()

# Explicit allow-list of static web asset extensions and MIME types.
# Prevents exposing source/meta files such as server.py, README.md, or archives.
ALLOWED_MIME_TYPES: dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
}

# TODO(security): Served over plain HTTP because this script is strictly for
# local loopback (127.0.0.1) hosting; use HTTPS when deploying publicly.
CSP_HEADER = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com; "
    "img-src 'self' data:; "
    "connect-src 'self'; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "frame-ancestors 'none'; "
    "form-action 'none'"
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _normalize_category(raw: object) -> str:
    if not isinstance(raw, str):
        return ""
    cleaned = " ".join(raw.strip().split())
    return cleaned


def _ensure_category(categories: list[str], name: str) -> str:
    """Return canonical category name (case-insensitive dedupe) and register if new."""
    cleaned = _normalize_category(name)
    if not cleaned or cleaned.lower() == "uncategorized":
        return "Uncategorized"
    if len(cleaned) > MAX_CATEGORY_LEN:
        raise ValueError(f"Category name must be at most {MAX_CATEGORY_LEN} characters")
    for existing in categories:
        if existing.lower() == cleaned.lower():
            return existing
    categories.append(cleaned)
    return cleaned


def _load_notes_data_unlocked(notes_path: Path) -> dict[str, list]:
    if not notes_path.exists():
        return {"categories": [], "notes": []}
    try:
        raw = json.loads(notes_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"categories": [], "notes": []}
    categories = [
        _normalize_category(c)
        for c in raw.get("categories", [])
        if isinstance(c, str) and _normalize_category(c)
    ]
    notes = [n for n in raw.get("notes", []) if isinstance(n, dict)]
    return {"categories": categories, "notes": notes}


def _save_notes_data_unlocked(notes_path: Path, data: dict[str, list]) -> None:
    notes_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = notes_path.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(tmp_path, notes_path)


def _validate_note_payload(payload: object, categories: list[str]) -> dict[str, str]:
    if not isinstance(payload, dict):
        raise ValueError("Request body must be a JSON object")

    raw_text = payload.get("text")
    if not isinstance(raw_text, str) or not raw_text.strip():
        raise ValueError("Note text is required")
    text = raw_text.strip()
    if len(text) > MAX_NOTE_TEXT_LEN:
        raise ValueError(f"Note text must be at most {MAX_NOTE_TEXT_LEN} characters")

    raw_title = payload.get("title", "")
    if not isinstance(raw_title, str):
        raise ValueError("Title must be a string")
    title = " ".join(raw_title.strip().split())
    if len(title) > MAX_NOTE_TITLE_LEN:
        raise ValueError(f"Title must be at most {MAX_NOTE_TITLE_LEN} characters")

    raw_period = payload.get("period", "unassigned")
    if not isinstance(raw_period, str) or raw_period not in ALLOWED_PERIODS:
        raise ValueError("Invalid period value")

    raw_category = payload.get("category", "")
    if raw_category is None:
        raw_category = ""
    if not isinstance(raw_category, str):
        raise ValueError("Category must be a string")
    category = _ensure_category(categories, raw_category)

    return {
        "title": title,
        "text": text,
        "period": raw_period,
        "category": category,
    }


def resolve_static_file(raw_target: str) -> tuple[Path, str] | None:
    """Resolve a request target to an allow-listed file inside ROOT_DIR."""
    decoded = unquote(urlsplit(raw_target).path)
    if "\x00" in decoded or "\\" in decoded:
        return None

    if decoded in ("", "/"):
        rel_parts = ["index.html"]
    else:
        rel_parts = [part for part in decoded.split("/") if part]
        if not rel_parts:
            rel_parts = ["index.html"]

    # Reject traversal segments and dotfiles/hidden directories (e.g. .git).
    for part in rel_parts:
        if part in (".", "..") or part.startswith("."):
            return None

    candidate = ROOT_DIR.joinpath(*rel_parts)
    try:
        resolved = candidate.resolve(strict=True)
    except OSError:
        return None

    # Enforce strict root directory boundary (blocks escaping symlinks and partial prefix matches).
    if not str(resolved).startswith(ROOT_PREFIX):
        return None

    if not resolved.is_file():
        return None

    mime_type = ALLOWED_MIME_TYPES.get(resolved.suffix.lower())
    if mime_type is None:
        return None

    return resolved, mime_type


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True


class SutraRequestHandler(BaseHTTPRequestHandler):
    server_version = "SutraLocal"
    sys_version = ""

    def _send_security_headers(self) -> None:
        self.send_header("Content-Security-Policy", CSP_HEADER)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        self.send_header("Cache-Control", "no-cache")

    def _send_plain_status(
        self,
        status: HTTPStatus,
        message: str,
        *,
        extra_headers: dict[str, str] | None = None,
        include_body: bool = True,
    ) -> None:
        body = f"{status.value} {message}\n".encode("utf-8")
        self.send_response(status)
        self._send_security_headers()
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if extra_headers:
            for key, value in extra_headers.items():
                self.send_header(key, value)
        self.end_headers()
        if include_body:
            self.wfile.write(body)

    def _send_json(
        self,
        status: HTTPStatus,
        payload: object,
        *,
        include_body: bool = True,
    ) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._send_security_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if include_body:
            self.wfile.write(body)

    def _check_local_api_guard(self, *, require_mutation_headers: bool) -> bool:
        """Protect local API endpoints against DNS rebinding and cross-site CSRF."""
        host_header = (self.headers.get("Host") or "").strip()
        if not LOCAL_HOST_RE.match(host_header):
            self._send_json(HTTPStatus.FORBIDDEN, {"error": "Forbidden host"})
            return False

        origin_header = (self.headers.get("Origin") or "").strip()
        if origin_header and not LOCAL_ORIGIN_RE.match(origin_header):
            self._send_json(HTTPStatus.FORBIDDEN, {"error": "Forbidden origin"})
            return False

        if require_mutation_headers:
            if (self.headers.get("X-Sutra-Client") or "").strip() != "local":
                self._send_json(HTTPStatus.FORBIDDEN, {"error": "Missing local client header"})
                return False

        return True

    def _read_json_body(self) -> tuple[object | None, bool]:
        content_type = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if content_type != "application/json":
            self._send_json(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, {"error": "Expected application/json"})
            return None, False

        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            self._send_json(HTTPStatus.LENGTH_REQUIRED, {"error": "Content-Length required"})
            return None, False

        try:
            length = int(raw_len)
        except ValueError:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid Content-Length"})
            return None, False

        if length < 0 or length > MAX_API_BODY_BYTES:
            self._send_json(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, {"error": "Payload too large"})
            return None, False

        raw_bytes = self.rfile.read(length)
        try:
            return json.loads(raw_bytes.decode("utf-8")), True
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Malformed JSON payload"})
            return None, False

    def _handle_api_get(self, path: str, *, include_body: bool) -> None:
        if not self._check_local_api_guard(require_mutation_headers=False):
            return
        if path == "/api/notes":
            with _NOTES_LOCK:
                data = _load_notes_data_unlocked(NOTES_FILE)
            self._send_json(HTTPStatus.OK, data, include_body=include_body)
            return
        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Unknown API endpoint"}, include_body=include_body)

    def _handle_api_post(self, path: str) -> None:
        if not self._check_local_api_guard(require_mutation_headers=True):
            return
        payload, ok = self._read_json_body()
        if not ok:
            return

        if path == "/api/notes":
            with _NOTES_LOCK:
                data = _load_notes_data_unlocked(NOTES_FILE)
                try:
                    fields = _validate_note_payload(payload, data["categories"])
                except ValueError as exc:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                    return

                now = _utc_now_iso()
                note = {
                    "id": f"note-{int(time.time() * 1000)}-{secrets.token_hex(3)}",
                    "title": fields["title"],
                    "text": fields["text"],
                    "period": fields["period"],
                    "category": fields["category"],
                    "createdAt": now,
                    "updatedAt": now,
                }
                data["notes"].insert(0, note)
                try:
                    _save_notes_data_unlocked(NOTES_FILE, data)
                except OSError:
                    self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "Failed to save note"})
                    return
            self._send_json(HTTPStatus.CREATED, {"note": note, "categories": data["categories"]})
            return

        if path == "/api/categories":
            if not isinstance(payload, dict):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Request body must be a JSON object"})
                return
            raw_name = payload.get("name", "")
            if not isinstance(raw_name, str) or not _normalize_category(raw_name):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Category name is required"})
                return
            with _NOTES_LOCK:
                data = _load_notes_data_unlocked(NOTES_FILE)
                try:
                    canonical = _ensure_category(data["categories"], raw_name)
                except ValueError as exc:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                    return
                if canonical == "Uncategorized":
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Reserved category name"})
                    return
                try:
                    _save_notes_data_unlocked(NOTES_FILE, data)
                except OSError:
                    self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "Failed to save category"})
                    return
            self._send_json(HTTPStatus.CREATED, {"category": canonical, "categories": data["categories"]})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Unknown API endpoint"})

    def _handle_api_put(self, path: str) -> None:
        if not self._check_local_api_guard(require_mutation_headers=True):
            return
        if not path.startswith("/api/notes/"):
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Unknown API endpoint"})
            return

        note_id = unquote(path[len("/api/notes/"):])
        if not NOTE_ID_RE.match(note_id):
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid note id"})
            return

        payload, ok = self._read_json_body()
        if not ok:
            return

        with _NOTES_LOCK:
            data = _load_notes_data_unlocked(NOTES_FILE)
            target = next((n for n in data["notes"] if n.get("id") == note_id), None)
            if target is None:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Note not found"})
                return
            try:
                fields = _validate_note_payload(payload, data["categories"])
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return

            target["title"] = fields["title"]
            target["text"] = fields["text"]
            target["period"] = fields["period"]
            target["category"] = fields["category"]
            target["updatedAt"] = _utc_now_iso()
            try:
                _save_notes_data_unlocked(NOTES_FILE, data)
            except OSError:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "Failed to update note"})
                return
        self._send_json(HTTPStatus.OK, {"note": target, "categories": data["categories"]})

    def _handle_api_delete(self, path: str) -> None:
        if not self._check_local_api_guard(require_mutation_headers=True):
            return

        if path.startswith("/api/notes/"):
            note_id = unquote(path[len("/api/notes/"):])
            if not NOTE_ID_RE.match(note_id):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid note id"})
                return
            with _NOTES_LOCK:
                data = _load_notes_data_unlocked(NOTES_FILE)
                before = len(data["notes"])
                data["notes"] = [n for n in data["notes"] if n.get("id") != note_id]
                if len(data["notes"]) == before:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Note not found"})
                    return
                try:
                    _save_notes_data_unlocked(NOTES_FILE, data)
                except OSError:
                    self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "Failed to delete note"})
                    return
            self._send_json(HTTPStatus.OK, {"deleted": note_id})
            return

        if path.startswith("/api/categories/"):
            cat_name = _normalize_category(unquote(path[len("/api/categories/"):]))
            if not cat_name:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid category name"})
                return
            with _NOTES_LOCK:
                data = _load_notes_data_unlocked(NOTES_FILE)
                before = len(data["categories"])
                data["categories"] = [c for c in data["categories"] if c.lower() != cat_name.lower()]
                if len(data["categories"]) == before:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Category not found"})
                    return
                for note in data["notes"]:
                    if str(note.get("category", "")).lower() == cat_name.lower():
                        note["category"] = "Uncategorized"
                try:
                    _save_notes_data_unlocked(NOTES_FILE, data)
                except OSError:
                    self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "Failed to delete category"})
                    return
            self._send_json(HTTPStatus.OK, {"deleted": cat_name, "categories": data["categories"]})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Unknown API endpoint"})

    def _handle_read(self, *, include_body: bool) -> None:
        clean_path = urlsplit(self.path).path
        if clean_path.startswith("/api/"):
            self._handle_api_get(clean_path, include_body=include_body)
            return

        result = resolve_static_file(self.path)
        if result is None:
            if clean_path == "/favicon.ico":
                self.send_response(HTTPStatus.NO_CONTENT)
                self._send_security_headers()
                self.end_headers()
                return
            self._send_plain_status(HTTPStatus.NOT_FOUND, "Not Found", include_body=include_body)
            return

        file_path, mime_type = result
        headers_sent = False
        try:
            file_size = file_path.stat().st_size
            with file_path.open("rb") as handle:
                self.send_response(HTTPStatus.OK)
                self._send_security_headers()
                self.send_header("Content-Type", mime_type)
                self.send_header("Content-Length", str(file_size))
                self.end_headers()
                headers_sent = True
                if include_body:
                    while True:
                        chunk = handle.read(CHUNK_SIZE)
                        if not chunk:
                            break
                        self.wfile.write(chunk)
        except BrokenPipeError:
            pass
        except OSError:
            if not headers_sent:
                self._send_plain_status(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    "Internal Server Error",
                    include_body=include_body,
                )

    def do_GET(self) -> None:  # noqa: N802
        self._handle_read(include_body=True)

    def do_HEAD(self) -> None:  # noqa: N802
        self._handle_read(include_body=False)

    def do_POST(self) -> None:  # noqa: N802
        clean_path = urlsplit(self.path).path
        if clean_path.startswith("/api/"):
            self._handle_api_post(clean_path)
            return
        self._method_not_allowed()

    def do_PUT(self) -> None:  # noqa: N802
        clean_path = urlsplit(self.path).path
        if clean_path.startswith("/api/"):
            self._handle_api_put(clean_path)
            return
        self._method_not_allowed()

    def do_DELETE(self) -> None:  # noqa: N802
        clean_path = urlsplit(self.path).path
        if clean_path.startswith("/api/"):
            self._handle_api_delete(clean_path)
            return
        self._method_not_allowed()

    def _method_not_allowed(self) -> None:
        self._send_plain_status(
            HTTPStatus.METHOD_NOT_ALLOWED,
            "Method Not Allowed",
            extra_headers={"Allow": "GET, HEAD"},
        )

    do_PATCH = _method_not_allowed  # noqa: N815
    do_OPTIONS = _method_not_allowed  # noqa: N815
    do_TRACE = _method_not_allowed  # noqa: N815
    do_CONNECT = _method_not_allowed  # noqa: N815


def parse_port(raw_value: str) -> int:
    try:
        port = int(raw_value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError(f"Invalid port: {raw_value!r}") from exc
    if not (1 <= port <= 65535):
        raise argparse.ArgumentTypeError("Port must be between 1 and 65535")
    return port


def main() -> int:
    parser = argparse.ArgumentParser(description="Run the local Sutra static server.")
    parser.add_argument(
        "-p",
        "--port",
        type=parse_port,
        default=None,
        help=f"Local TCP port to listen on (default: $PORT or {DEFAULT_PORT}).",
    )
    args = parser.parse_args()
    if args.port is None:
        raw_env_port = os.environ.get("PORT", str(DEFAULT_PORT))
        try:
            port = parse_port(raw_env_port)
        except argparse.ArgumentTypeError as exc:
            parser.error(f"Invalid PORT environment variable: {exc}")
    else:
        port = args.port

    try:
        server = ReusableThreadingHTTPServer((HOST, port), SutraRequestHandler)
    except OSError as exc:
        print(f"Could not start server on http://{HOST}:{port} — {exc}", file=sys.stderr)
        return 1

    print(f"Serving Sutra at http://{HOST}:{port} (press Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping server...")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
