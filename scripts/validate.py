#!/usr/bin/env python3
"""Zero-dependency validation suite for Sutra.

Checks:
  1. data/bytes.json schema, unique kebab-case IDs, valid 3-pill values, plain-text cleanliness
  2. DOM ID parity between js/*.js getElementById() calls and index.html
  3. Frontend security checks (zero innerHTML / unsafe sinks / inline styles or handlers)
  4. Local ES-module syntax (via macOS jsc or node if available)
  5. In-memory HTTP checks against server.py for all HTML/CSS/JS/JSON assets & blocked paths
"""

from __future__ import annotations

from collections import Counter
import io
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{3,8}$")
REQUIRED_KEYS = {"id", "question", "explanation", "period", "subPeriod", "theme"}
ALLOWED_KEYS = REQUIRED_KEYS | {"dateLabel"}
UNSAFE_JS_RE = re.compile(
    r"\.(?:innerHTML|outerHTML)\b"
    r"|\binsertAdjacentHTML\s*\("
    r"|\bdocument\.write\s*\("
    r"|\beval\s*\("
    r"|\bnew\s+Function\s*\("
)
MACOS_JSC = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")


def validate_bytes(errors: list[str], warnings: list[str]) -> None:
    data_path = ROOT / "data" / "bytes.json"
    try:
        payload = json.loads(data_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        errors.append(f"Failed to parse data/bytes.json: {exc}")
        return

    meta = payload.get("meta")
    items = payload.get("bytes")
    if not isinstance(meta, dict) or not isinstance(items, list):
        errors.append("data/bytes.json must contain 'meta' object and 'bytes' array")
        return

    periods = meta.get("periods", [])
    valid_periods = set()
    for period in periods:
        pid = period.get("id")
        if not pid or pid in valid_periods:
            errors.append(f"Invalid or duplicate period id in meta.periods: {pid!r}")
        valid_periods.add(pid)
        if not HEX_COLOR_RE.match(str(period.get("accent", ""))):
            errors.append(f"Invalid hex accent for period {pid!r}: {period.get('accent')!r}")

    configured_subs = list(meta.get("subPeriods", []))
    configured_themes = list(meta.get("themes", []))
    if len(configured_subs) != len(set(configured_subs)):
        errors.append("Duplicate entry in meta.subPeriods")
    if len(configured_themes) != len(set(configured_themes)):
        errors.append("Duplicate entry in meta.themes")

    sub_meta = meta.get("subPeriodMeta", {})
    if not isinstance(sub_meta, dict):
        errors.append("meta.subPeriodMeta must be an object when present")
    else:
        for key in sub_meta:
            if key not in configured_subs:
                warnings.append(f"meta.subPeriodMeta key not listed in meta.subPeriods: {key!r}")

    seen_ids: set[str] = set()
    seen_questions: dict[str, str] = {}
    used_subs: set[str] = set()
    used_themes: set[str] = set()

    for idx, item in enumerate(items, 1):
        if not isinstance(item, dict):
            errors.append(f"Byte #{idx} is not an object")
            continue

        bid = item.get("id", "")
        if not isinstance(bid, str) or not SLUG_RE.match(bid):
            errors.append(f"Byte #{idx} has invalid kebab-case id: {bid!r}")
        elif bid in seen_ids:
            errors.append(f"Duplicate byte id: {bid!r}")
        seen_ids.add(bid)

        keys = set(item.keys())
        missing = REQUIRED_KEYS - keys
        extra = keys - ALLOWED_KEYS
        if missing:
            errors.append(f"{bid}: missing required keys {sorted(missing)}")
        if extra:
            errors.append(f"{bid}: unexpected keys {sorted(extra)}")

        if item.get("period") not in valid_periods:
            errors.append(f"{bid}: invalid period {item.get('period')!r}")

        sp = item.get("subPeriod", "")
        th = item.get("theme", "")
        if not isinstance(sp, str) or not sp.strip():
            errors.append(f"{bid}: empty subPeriod")
        else:
            used_subs.add(sp)
            if sp not in configured_subs:
                warnings.append(f"{bid}: subPeriod {sp!r} not pre-listed in meta.subPeriods")

        if not isinstance(th, str) or not th.strip():
            errors.append(f"{bid}: empty theme")
        else:
            used_themes.add(th)
            if th not in configured_themes:
                warnings.append(f"{bid}: theme {th!r} not pre-listed in meta.themes")

        q = str(item.get("question", "")).strip()
        exp = str(item.get("explanation", "")).strip()
        if not q or not exp:
            errors.append(f"{bid}: empty question or explanation")

        norm_q = q.lower()
        if norm_q in seen_questions:
            warnings.append(f"{bid}: identical question to {seen_questions[norm_q]}")
        seen_questions[norm_q] = bid

        if "*" in q or "*" in exp:
            errors.append(f"{bid}: raw markdown asterisk '*' found in plain-text field")
        if "http://" in exp or "https://" in exp:
            warnings.append(f"{bid}: raw URL found in explanation")

    for unused in sorted(set(configured_subs) - used_subs):
        warnings.append(f"Unused subPeriod in meta.subPeriods: {unused!r}")
    for unused in sorted(set(configured_themes) - used_themes):
        warnings.append(f"Unused theme in meta.themes: {unused!r}")

    period_counts = dict(Counter(b.get("period") for b in items if isinstance(b, dict)))
    word_counts = [len(str(b.get("explanation", "")).split()) for b in items if isinstance(b, dict)]
    wc_summary = f"{min(word_counts)}..{max(word_counts)}w" if word_counts else "n/a"
    print(f"[bytes] {len(items)} bytes | periods={period_counts} | words={wc_summary}")


def validate_frontend(errors: list[str], warnings: list[str]) -> None:
    html_path = ROOT / "index.html"
    html = html_path.read_text(encoding="utf-8")
    html_ids = set(re.findall(r'\bid="([^"]+)"', html))

    if re.search(r"\sstyle=", html, re.I):
        errors.append("index.html contains inline style= attribute (violates strict CSP)")
    if re.search(r"\son[a-z]+=", html, re.I):
        errors.append("index.html contains inline on*= event handler")

    css_refs = re.findall(r'<link[^>]+href="([^"]+\.css)"', html)
    for href in css_refs:
        if href.startswith(("http://", "https://")):
            continue
        if not (ROOT / href).is_file():
            errors.append(f"Missing stylesheet referenced in index.html: {href}")

    js_files = sorted((ROOT / "js").glob("*.js"))
    if not js_files:
        errors.append("No JS modules found under js/")
        return

    referenced_ids: set[str] = set()
    for js_file in js_files:
        src = js_file.read_text(encoding="utf-8")
        rel = js_file.relative_to(ROOT)
        referenced_ids.update(re.findall(r'getElementById\("([^"]+)"\)', src))
        for match in UNSAFE_JS_RE.finditer(src):
            errors.append(f"{rel}: unsafe DOM/JS sink {match.group(0)!r}")

        # Verify relative static ES module imports exist on disk.
        for imp in re.findall(r'from\s+"(\.[^"]+)"', src):
            target = (js_file.parent / imp).resolve()
            if not target.is_file():
                errors.append(f"{rel}: broken relative import {imp!r}")

    missing_ids = sorted(referenced_ids - html_ids)
    if missing_ids:
        errors.append(f"JS references missing HTML IDs: {missing_ids}")
    else:
        print(f"[dom]   {len(referenced_ids)}/{len(referenced_ids)} IDs matched | {len(js_files)} JS modules | {len(css_refs)} CSS files")

    # Syntax check JS modules if jsc or node is available.
    if MACOS_JSC.is_file():
        for js_file in js_files:
            cmd = [str(MACOS_JSC), "-e", f"checkModuleSyntax(read({json.dumps(str(js_file))}));"]
            proc = subprocess.run(cmd, capture_output=True, text=True)
            if proc.returncode != 0:
                errors.append(f"JS syntax error in {js_file.relative_to(ROOT)}: {proc.stderr or proc.stdout}")
        print(f"[js]    ES module syntax OK via jsc ({len(js_files)} files)")
    elif shutil.which("node"):
        for js_file in js_files:
            proc = subprocess.run(["node", "--check", str(js_file)], capture_output=True, text=True)
            if proc.returncode != 0:
                errors.append(f"JS syntax error in {js_file.relative_to(ROOT)}: {proc.stderr or proc.stdout}")
        print(f"[js]    Syntax OK via node ({len(js_files)} files)")
    else:
        warnings.append("Skipped JS syntax check (neither jsc nor node found)")


def validate_server(errors: list[str]) -> None:
    sys.path.insert(0, str(ROOT))
    import server  # noqa: PLC0415

    class MockSocket:
        def __init__(self, raw_request: bytes) -> None:
            self._r = io.BytesIO(raw_request)
            self._w = io.BytesIO()

        def makefile(self, mode: str, *_args: object, **_kwargs: object) -> io.BytesIO:
            return self._r if "r" in mode else self._w

        def sendall(self, data: bytes) -> None:
            self._w.write(data)

        def close(self) -> None:
            pass

    class QuietHandler(server.SutraRequestHandler):
        def log_message(self, format: str, *args: object) -> None:  # noqa: A002
            pass

    def request(
        method: str,
        path: str,
        *,
        body: bytes | None = None,
        headers: dict[str, str] | None = None,
    ) -> tuple[int, bytes]:
        hdrs = {"Host": "127.0.0.1:8080"}
        if body is not None:
            hdrs["Content-Length"] = str(len(body))
        if headers:
            hdrs.update(headers)
        lines = [f"{method} {path} HTTP/1.1"] + [f"{k}: {v}" for k, v in hdrs.items()]
        raw_req = ("\r\n".join(lines) + "\r\n\r\n").encode("utf-8") + (body or b"")
        sock = MockSocket(raw_req)
        QuietHandler(sock, ("127.0.0.1", 55555), None)
        raw_resp = sock._w.getvalue()
        status_line, _, resp_body = raw_resp.partition(b"\r\n\r\n")
        parts = status_line.split(b" ", 2)
        code = int(parts[1]) if len(parts) >= 2 and parts[1].isdigit() else 0
        return code, resp_body

    ok_paths = [
        "/",
        "/data/bytes.json",
        "/data/notes.json",
        *(f"/css/{p.name}" for p in sorted((ROOT / "css").glob("*.css"))),
        *(f"/js/{p.name}" for p in sorted((ROOT / "js").glob("*.js"))),
    ]
    for path in ok_paths:
        code, _ = request("GET", path)
        if code != 200:
            errors.append(f"server.py GET {path} returned {code} (expected 200)")

    blocked_paths = ["/server.py", "/scripts/validate.py", "/README.md", "/.git/HEAD", "/../etc/passwd"]
    for path in blocked_paths:
        code, _ = request("GET", path)
        if code != 404:
            errors.append(f"server.py GET {path} returned {code} (expected 404)")

    if request("GET", "/favicon.ico")[0] != 204:
        errors.append("server.py GET /favicon.ico did not return 204")
    if request("POST", "/")[0] != 405:
        errors.append("server.py POST / did not return 405")

    # Notes API security & CRUD lifecycle tests using a temporary file.
    orig_notes_file = server.NOTES_FILE
    local_json_hdrs = {
        "Content-Type": "application/json",
        "X-Sutra-Client": "local",
        "Origin": "http://127.0.0.1:8080",
    }
    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            server.NOTES_FILE = Path(tmpdir) / "notes.json"

            # Security checks
            if request("POST", "/api/notes", body=b'{"text":"x"}', headers={"Content-Type": "application/json"})[0] != 403:
                errors.append("API allowed POST /api/notes without X-Sutra-Client header")
            if request("POST", "/api/notes", body=b'{"text":"x"}', headers={**local_json_hdrs, "Host": "evil.example"})[0] != 403:
                errors.append("API allowed spoofed Host header")
            if request("POST", "/api/notes", body=b'{"text":"x"}', headers={**local_json_hdrs, "Origin": "https://evil.example"})[0] != 403:
                errors.append("API allowed cross-origin Origin header")
            if request("POST", "/api/notes", body=b'{"text":"x","period":"bogus"}', headers=local_json_hdrs)[0] != 400:
                errors.append("API allowed invalid period")
            if request("POST", "/api/notes", body=b"", headers={**local_json_hdrs, "Content-Length": str(server.MAX_API_BODY_BYTES + 1)})[0] != 413:
                errors.append("API did not reject oversized payload with 413")

            # CRUD flow
            code, raw = request("GET", "/api/notes")
            if code != 200 or json.loads(raw) != {"categories": [], "notes": []}:
                errors.append(f"GET /api/notes unexpected initial response: {code}")

            code, raw = request(
                "POST",
                "/api/notes",
                body=json.dumps({
                    "title": "Indus weights",
                    "text": "Raw excerpt on standardized binary weights.",
                    "period": "ancient",
                    "category": "Book Excerpts",
                }).encode("utf-8"),
                headers=local_json_hdrs,
            )
            if code != 201:
                errors.append(f"POST /api/notes failed with {code}")
            else:
                created = json.loads(raw)
                note_id = created["note"]["id"]
                if "Book Excerpts" not in created["categories"]:
                    errors.append("POST /api/notes did not auto-register new category")

                code, _ = request(
                    "PUT",
                    f"/api/notes/{note_id}",
                    body=json.dumps({
                        "title": "Indus trade weights",
                        "text": "Updated excerpt.",
                        "period": "ancient",
                        "category": "Book Excerpts",
                    }).encode("utf-8"),
                    headers=local_json_hdrs,
                )
                if code != 200:
                    errors.append(f"PUT /api/notes/{note_id} failed with {code}")

                code, _ = request(
                    "DELETE",
                    f"/api/categories/{quote('Book Excerpts')}",
                    headers={"X-Sutra-Client": "local"},
                )
                if code != 200:
                    errors.append(f"DELETE /api/categories failed with {code}")
                else:
                    _, after_cat_del = request("GET", "/api/notes")
                    saved_notes = json.loads(after_cat_del)["notes"]
                    if not saved_notes or saved_notes[0]["category"] != "Uncategorized":
                        errors.append("Deleting category did not reassign notes to Uncategorized")

                code, _ = request(
                    "DELETE",
                    f"/api/notes/{note_id}",
                    headers={"X-Sutra-Client": "local"},
                )
                if code != 200:
                    errors.append(f"DELETE /api/notes/{note_id} failed with {code}")
    finally:
        server.NOTES_FILE = orig_notes_file

    print(
        f"[http]  {len(ok_paths)} assets=200 | {len(blocked_paths)} sensitive=404 | "
        "POST /=405 | Notes API CRUD + CSRF/Host/size guards OK"
    )


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    validate_bytes(errors, warnings)
    validate_frontend(errors, warnings)
    validate_server(errors)

    for warning in warnings:
        print(f"WARN:  {warning}")
    for error in errors:
        print(f"ERROR: {error}", file=sys.stderr)

    if errors:
        print(f"\nValidation FAILED ({len(errors)} error(s), {len(warnings)} warning(s)).", file=sys.stderr)
        return 1

    print(f"\nValidation PASSED (0 errors, {len(warnings)} warning(s)).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
