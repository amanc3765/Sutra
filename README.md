# Sutra — Everyday India, Traced Back in Time

A lightweight, zero-dependency dark-theme website for learning Indian history through short, everyday **"why is today the way it is?"** bytes.

Built with plain **HTML, CSS, JavaScript, and a single JSON dataset (`data/bytes.json`)** so it runs forever with zero build pipelines and deploys directly to **GitHub Pages** for free.

---

## Project Structure

```text
Sutra/
├── index.html          # Page layout & reader modal
├── styles.css          # Warm archival dark theme & responsive styles
├── app.js              # Filtering (Period, Theme, Culture), search, hash URLs
├── server.py           # Lightweight local Python server (default port 8080)
├── data/
│   └── bytes.json      # All history bytes & period/theme definitions (edit here!)
├── images/             # Artwork for each byte
└── README.md           # This guide
```

---

## Publishing for Free on GitHub Pages (`<username>.github.io`)

1. **Create a free GitHub repository** (e.g. `sutra-history` or `<your-username>.github.io`).
2. **Upload or push these files** to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial launch: Indian history bytes"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<repo-name>.git
   git push -u origin main
   ```
3. **Enable GitHub Pages**:
   - In your GitHub repo, open **Settings → Pages**.
   - Under **Build and deployment → Source**, choose **Deploy from a branch**.
   - Select **`main`** and folder **`/ (root)`**, then click **Save**.
   - Within ~1 minute, your site is live at:
     - `https://<your-username>.github.io/<repo-name>/` (or `https://<your-username>.github.io/` if named `<your-username>.github.io`).

Every future commit (or edit made directly in GitHub's web editor) updates the live site automatically.

---

## How to Add a New History Byte

1. *(Optional)* Drop an image into `images/` (landscape `16:10` works best; if omitted, the site renders a clean archival placeholder automatically).
2. Open `data/bytes.json` and append a new object inside the `"bytes"` array:

```json
{
  "id": "unique-url-slug",
  "hook": "Why do we do X today?",
  "title": "Short Editorial Title",
  "period": "ancient",
  "subEra": "Vedic Age",
  "dateLabel": "~1500 – 500 BCE",
  "theme": "Rituals",
  "cultureTags": ["Vedic", "Pan-Indian"],
  "image": "images/your-image.png",
  "imageAlt": "Accessible description of the image",
  "today": "One sentence describing the modern everyday habit or observation.",
  "shortByte": "The crisp 1–2 sentence historical answer connecting today to the past.",
  "moreInfo": [
    "Paragraph 1 with richer story and historical nuance.",
    "Paragraph 2 connecting it forward to modern life."
  ],
  "keyTerms": [
    { "term": "Term Name", "meaning": "Short definition." }
  ],
  "sources": [
    "Book, inscription, or primary reference"
  ],
  "relatedIds": ["vedic-wedding-fire"]
}
```

### Good to Know
- **Valid `period` values**: `"ancient"`, `"medieval"`, `"modern"`, `"post-modern"`.
- **New themes & culture tags are automatic**: If you add `"theme": "Architecture"` or `"cultureTags": ["Chola"]` to any byte, the UI automatically creates the filter pill and counts — no JS edits required.
- **Direct shareable links**: Every byte automatically gets a shareable URL hash: `#byte/<id>` (for example, `#byte/vedic-wedding-fire`).

---

## Local Hosting (Python on Port 8080)

Because browsers block `fetch('data/bytes.json')` on raw `file://` URLs, serve the site locally using the included zero-dependency Python script:

```bash
python3 server.py
# Open http://127.0.0.1:8080 (or http://localhost:8080)
```

To use a different port:

```bash
python3 server.py --port 8081
```

Or use Python's built-in static server directly from the repository root:

```bash
python3 -m http.server 8080 --bind 127.0.0.1
# Open http://127.0.0.1:8080
```
