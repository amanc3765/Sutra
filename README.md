# Sutra — Everyday India, Traced Back in Time

A lightweight, zero-dependency dark-theme static website for learning Indian history through short, everyday **"why is today the way it is?"** text bytes.

Built with plain **HTML, modular CSS, native ES modules, and a single JSON dataset (`data/bytes.json`)** — no bundlers, no frameworks, zero build step, ready for local Python hosting or **GitHub Pages**.

---

## Project Structure

```text
Sutra/
├── index.html             # Semantic layout & focus reader modal shell
├── server.py              # Hardened local Python server (127.0.0.1:8080)
├── css/
│   ├── base.css           # Design tokens, reset, header, hero, footer
│   ├── controls.css       # Period timeline strip, sub-period/theme pills, status bar
│   ├── cards.css          # Text-only byte cards, grouped sections, dividers, empty state
│   └── reader.css         # Focus reader modal & responsive layout
├── js/
│   ├── main.js            # Entry point, data loading, delegated events, hash routing
│   ├── state.js           # Store, precomputed search index, filtering & grouping
│   ├── dom.js             # Safe DOM helpers (zero innerHTML) & 3-pill builder
│   ├── filters.js         # Hero stats, timeline strip, sub-period/theme pills, status bar
│   ├── grid.js            # Flat & grouped card grids with horizontal section dividers
│   └── reader.js          # Focus reader modal, keyboard nav, focus restore, share link
├── data/
│   └── bytes.json         # All history bytes & period/sub-period/theme metadata
├── scripts/
│   └── validate.py        # Zero-dependency schema, DOM, security & HTTP test runner
└── README.md              # This guide
```

---

## Local Hosting (Python on Port 8080)

Because browsers block `fetch('data/bytes.json')` on raw `file://` URLs, serve the site locally with the included zero-dependency Python script:

```bash
python3 server.py
# Open http://127.0.0.1:8080
```

Use a custom port:

```bash
python3 server.py --port 8081
```

Or use Python's built-in static server:

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

---

## Validating Changes

Run the built-in validator after editing bytes, HTML, CSS, or JS:

```bash
python3 scripts/validate.py
```

It checks `data/bytes.json` schema/slugs/pills/plain-text cleanliness, DOM ID parity, frontend security (`innerHTML`, inline styles/handlers), ES module syntax, and `server.py` HTTP routes & blocked paths.

---

## How to Add or Group History Bytes

Open `data/bytes.json` and append a new plain-text object inside `"bytes"` with its **3 pills** (`period`, `subPeriod`, and `theme`):

```json
{
  "id": "unique-url-slug",
  "question": "Why do we do X today?",
  "explanation": "A crisp plain-text explanation connecting today's everyday life back to its historical roots.",
  "period": "ancient",
  "subPeriod": "Vedic",
  "theme": "Culture",
  "dateLabel": "~1500 – 500 BCE"
}
```

### Data-Driven Options
- **Valid `period` values**: `"ancient"`, `"medieval"`, `"modern"`, `"post-modern"`.
- **Automatic filter pills**: Add new `"subPeriod"` or `"theme"` strings to `meta.subPeriods` / `meta.themes` to control their display order (unlisted values still auto-appear).
- **Sub-period sections & dividers**: Set `"groupBySubPeriod": true` on any period in `meta.periods` (enabled on `medieval`), and add optional `span` / `major` badges inside `meta.subPeriodMeta`.
- **Plain text only**: Avoid raw markdown (`*` / `**`), as bytes are safely rendered via `textContent`.
- **Direct shareable links**: Every byte gets a URL hash `#byte/<id>` (e.g. `#byte/vedic-wedding-fire`).

---

## Publishing on GitHub Pages

1. Push to your GitHub repository (`main` branch).
2. Open **Settings → Pages** → **Deploy from a branch** → select **`main`** and folder **`/ (root)`**.
3. Wait ~1 minute for the live URL at `https://<username>.github.io/<repo>/`.
