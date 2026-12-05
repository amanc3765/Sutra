#!/usr/bin/env python3
"""Simple local static HTTP server for Sutra on http://127.0.0.1:8080.

Zero third-party dependencies — uses only the Python 3 standard library.
"""

from __future__ import annotations

import argparse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit

HOST = "127.0.0.1"  # Localhost only; do not bind to 0.0.0.0 for local preview.
DEFAULT_PORT = 8080
CHUNK_SIZE = 65536
ROOT_DIR = Path(__file__).resolve().parent
ROOT_PREFIX = str(ROOT_DIR) + os.sep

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

# TODO(security): 'unsafe-inline' is included in style-src because the existing
# app.js renders inline CSS custom properties (e.g. style="--period-accent: ...").
# Move those to CSSOM style.setProperty() calls to drop 'unsafe-inline'.
# TODO(security): Served over plain HTTP because this script is strictly for
# local loopback (127.0.0.1) hosting; use HTTPS when deploying publicly.
CSP_HEADER = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; "
    "font-src 'self' https://fonts.gstatic.com; "
    "img-src 'self' data:; "
    "connect-src 'self'; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "frame-ancestors 'none'; "
    "form-action 'none'"
)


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

    def _handle_read(self, *, include_body: bool) -> None:
        result = resolve_static_file(self.path)
        if result is None:
            if urlsplit(self.path).path == "/favicon.ico":
                self.send_response(HTTPStatus.NO_CONTENT)
                self._send_security_headers()
                self.end_headers()
                return
            self._send_plain_status(HTTPStatus.NOT_FOUND, "Not Found", include_body=include_body)
            return

        file_path, mime_type = result
        try:
            file_size = file_path.stat().st_size
            with file_path.open("rb") as handle:
                self.send_response(HTTPStatus.OK)
                self._send_security_headers()
                self.send_header("Content-Type", mime_type)
                self.send_header("Content-Length", str(file_size))
                self.end_headers()
                if include_body:
                    while True:
                        chunk = handle.read(CHUNK_SIZE)
                        if not chunk:
                            break
                        self.wfile.write(chunk)
        except BrokenPipeError:
            pass
        except OSError:
            self._send_plain_status(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                "Internal Server Error",
                include_body=include_body,
            )

    def do_GET(self) -> None:  # noqa: N802
        self._handle_read(include_body=True)

    def do_HEAD(self) -> None:  # noqa: N802
        self._handle_read(include_body=False)

    def _method_not_allowed(self) -> None:
        self._send_plain_status(
            HTTPStatus.METHOD_NOT_ALLOWED,
            "Method Not Allowed",
            extra_headers={"Allow": "GET, HEAD"},
        )

    do_POST = _method_not_allowed  # noqa: N815
    do_PUT = _method_not_allowed  # noqa: N815
    do_DELETE = _method_not_allowed  # noqa: N815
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
