/**
 * Sutra — Everyday India, Traced Back in Time
 * Zero-dependency vanilla ES module powering filtering, search, hash routing,
 * and the reader modal directly from data/bytes.json.
 */

const state = {
  meta: null,
  bytes: [],
  period: "all",
  theme: "all",
  culture: "all",
  query: "",
  activeByteId: null,
  culturesExpanded: false,
};

const els = {
  heroStats: document.getElementById("hero-stats"),
  periodFilters: document.getElementById("period-filters"),
  periodSummary: document.getElementById("period-summary"),
  themeFilters: document.getElementById("theme-filters"),
  cultureFilters: document.getElementById("culture-filters"),
  toggleCulturesBtn: document.getElementById("toggle-cultures-btn"),
  searchInput: document.getElementById("search-input"),
  resultsCount: document.getElementById("results-count"),
  activeChips: document.getElementById("active-chips"),
  clearFiltersBtn: document.getElementById("clear-filters-btn"),
  emptyResetBtn: document.getElementById("empty-reset-btn"),
  brandReset: document.getElementById("brand-reset"),
  randomByteBtn: document.getElementById("random-byte-btn"),
  byteGrid: document.getElementById("byte-grid"),
  emptyState: document.getElementById("empty-state"),

  // Reader Modal
  readerBackdrop: document.getElementById("reader-backdrop"),
  readerDialog: document.getElementById("reader-dialog"),
  readerScroll: document.getElementById("reader-scroll"),
  readerClose: document.getElementById("reader-close"),
  readerPrev: document.getElementById("reader-prev"),
  readerNext: document.getElementById("reader-next"),
  readerPosition: document.getElementById("reader-position"),
  readerCopyLink: document.getElementById("reader-copy-link"),
  readerMedia: document.getElementById("reader-media"),
  readerMetaRow: document.getElementById("reader-meta-row"),
  readerHook: document.getElementById("reader-hook"),
  readerTitle: document.getElementById("reader-title"),
  readerToday: document.getElementById("reader-today"),
  readerShortByte: document.getElementById("reader-short-byte"),
  readerMoreInfo: document.getElementById("reader-more-info"),
  readerMoreSection: document.getElementById("reader-more-section"),
  readerTermsSection: document.getElementById("reader-terms-section"),
  readerTerms: document.getElementById("reader-terms"),
  readerTags: document.getElementById("reader-tags"),
  readerSourcesSection: document.getElementById("reader-sources-section"),
  readerSources: document.getElementById("reader-sources"),
  readerRelatedSection: document.getElementById("reader-related-section"),
  readerRelated: document.getElementById("reader-related"),
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getPeriodMeta(periodId) {
  return (
    state.meta?.periods?.find((p) => p.id === periodId) || {
      id: periodId,
      label: periodId,
      span: "",
      accent: "#D49A52",
      summary: "",
    }
  );
}

function getAllThemes() {
  const configured = state.meta?.themes || [];
  const discovered = state.bytes.map((b) => b.theme).filter(Boolean);
  return [...new Set([...configured, ...discovered])];
}

function getAllCulturesWithCounts() {
  const counts = new Map();
  for (const item of state.bytes) {
    for (const tag of item.cultureTags || []) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function matchesSearch(item, q) {
  if (!q) return true;
  const periodLabel = getPeriodMeta(item.period).label;
  const haystack = [
    item.hook,
    item.title,
    item.subEra,
    item.dateLabel,
    item.theme,
    periodLabel,
    item.today,
    item.shortByte,
    ...(item.cultureTags || []),
    ...(item.moreInfo || []),
    ...(item.keyTerms || []).map((t) => `${t.term} ${t.meaning}`),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

function getFilteredBytes() {
  const q = state.query.trim().toLowerCase();
  return state.bytes.filter((item) => {
    if (state.period !== "all" && item.period !== state.period) return false;
    if (state.theme !== "all" && item.theme !== state.theme) return false;
    if (state.culture !== "all" && !(item.cultureTags || []).includes(state.culture)) return false;
    return matchesSearch(item, q);
  });
}

function renderStats() {
  const themesCount = getAllThemes().length;
  const culturesCount = getAllCulturesWithCounts().length;
  els.heroStats.innerHTML = `
    <div class="stat-item">
      <span class="stat-value">${state.bytes.length}</span>
      <span class="stat-label">Bytes</span>
    </div>
    <div class="stat-item">
      <span class="stat-value">${state.meta.periods.length}</span>
      <span class="stat-label">Periods</span>
    </div>
    <div class="stat-item">
      <span class="stat-value">${themesCount}</span>
      <span class="stat-label">Themes</span>
    </div>
    <div class="stat-item">
      <span class="stat-value">${culturesCount}</span>
      <span class="stat-label">Culture Tags</span>
    </div>
  `;
}

function renderPeriodFilters() {
  const counts = new Map();
  for (const item of state.bytes) {
    counts.set(item.period, (counts.get(item.period) || 0) + 1);
  }

  const allActive = state.period === "all";
  const periodButtons = [
    `
      <button type="button" class="period-btn ${allActive ? "is-active" : ""}" data-period="all" style="--period-accent: #D49A52">
        <span class="period-top">
          <span class="period-name">All Periods</span>
          <span class="period-count">${state.bytes.length}</span>
        </span>
        <span class="period-span">~3300 BCE – Present</span>
      </button>
    `,
    ...state.meta.periods.map((period) => {
      const count = counts.get(period.id) || 0;
      const isActive = state.period === period.id;
      return `
        <button type="button" class="period-btn ${isActive ? "is-active" : ""}" data-period="${escapeHtml(period.id)}" style="--period-accent: ${escapeHtml(period.accent)}">
          <span class="period-top">
            <span class="period-name">${escapeHtml(period.label)}</span>
            <span class="period-count">${count}</span>
          </span>
          <span class="period-span">${escapeHtml(period.span)}</span>
        </button>
      `;
    }),
  ];

  els.periodFilters.innerHTML = periodButtons.join("");

  if (state.period === "all") {
    els.periodSummary.textContent = "Explore across all four arcs of Indian history";
  } else {
    const activePeriod = getPeriodMeta(state.period);
    els.periodSummary.textContent = activePeriod.summary || activePeriod.span;
  }
}

function renderThemeFilters() {
  const themes = getAllThemes();
  const counts = new Map();
  for (const item of state.bytes) {
    counts.set(item.theme, (counts.get(item.theme) || 0) + 1);
  }

  const pills = [
    `<button type="button" class="filter-pill ${state.theme === "all" ? "is-active" : ""}" data-theme="all">All Themes</button>`,
    ...themes.map((theme) => {
      const count = counts.get(theme) || 0;
      const isActive = state.theme === theme;
      return `
        <button type="button" class="filter-pill ${isActive ? "is-active" : ""}" data-theme="${escapeHtml(theme)}">
          <span>${escapeHtml(theme)}</span>
          <span class="filter-pill-count">${count}</span>
        </button>
      `;
    }),
  ];

  els.themeFilters.innerHTML = pills.join("");
}

function renderCultureFilters() {
  const cultures = getAllCulturesWithCounts();
  const pills = [
    `<button type="button" class="filter-pill ${state.culture === "all" ? "is-active" : ""}" data-culture="all">All Cultures</button>`,
    ...cultures.map(([tag, count]) => {
      const isActive = state.culture === tag;
      return `
        <button type="button" class="filter-pill ${isActive ? "is-active" : ""}" data-culture="${escapeHtml(tag)}">
          <span>${escapeHtml(tag)}</span>
          <span class="filter-pill-count">${count}</span>
        </button>
      `;
    }),
  ];

  els.cultureFilters.innerHTML = pills.join("");
  els.cultureFilters.classList.toggle("is-expanded", state.culturesExpanded);

  const hasOverflow = cultures.length + 1 > 8;
  els.toggleCulturesBtn.hidden = !hasOverflow;
  els.toggleCulturesBtn.textContent = state.culturesExpanded ? "Show fewer" : `Show all (${cultures.length})`;
  els.toggleCulturesBtn.setAttribute("aria-expanded", String(state.culturesExpanded));
}

function renderActiveStatus(filteredCount) {
  const total = state.bytes.length;
  els.resultsCount.textContent =
    filteredCount === total
      ? `Showing all ${total} history bytes`
      : `Showing ${filteredCount} of ${total} history bytes`;

  const chips = [];
  if (state.period !== "all") {
    chips.push({ kind: "period", label: `Period: ${getPeriodMeta(state.period).label}` });
  }
  if (state.theme !== "all") {
    chips.push({ kind: "theme", label: `Theme: ${state.theme}` });
  }
  if (state.culture !== "all") {
    chips.push({ kind: "culture", label: `Culture: ${state.culture}` });
  }
  if (state.query.trim()) {
    chips.push({ kind: "query", label: `Search: "${state.query.trim()}"` });
  }

  els.activeChips.innerHTML = chips
    .map(
      (chip) => `
      <span class="active-chip">
        <span>${escapeHtml(chip.label)}</span>
        <button type="button" data-remove-filter="${escapeHtml(chip.kind)}" aria-label="Remove ${escapeHtml(chip.label)}">&times;</button>
      </span>
    `
    )
    .join("");

  els.clearFiltersBtn.hidden = chips.length === 0;
}

function buildMediaHtml(item) {
  if (!item.image) {
    return `
      <div class="media-fallback">
        <span class="media-fallback-era">${escapeHtml(item.subEra || getPeriodMeta(item.period).label)}</span>
      </div>
    `;
  }
  return `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.imageAlt || item.title)}" loading="lazy" />`;
}

function renderGrid() {
  const filtered = getFilteredBytes();
  renderActiveStatus(filtered.length);

  if (filtered.length === 0) {
    els.byteGrid.innerHTML = "";
    els.emptyState.hidden = false;
    return;
  }

  els.emptyState.hidden = true;
  els.byteGrid.innerHTML = filtered
    .map((item) => {
      const periodMeta = getPeriodMeta(item.period);
      const visibleTags = (item.cultureTags || []).slice(0, 3);
      return `
        <article class="byte-card" data-byte-id="${escapeHtml(item.id)}" tabindex="0" role="button" aria-label="Read byte: ${escapeHtml(item.hook)}">
          <div class="byte-card-media">
            ${buildMediaHtml(item)}
            <span class="card-era-badge" style="--era-color: ${escapeHtml(periodMeta.accent)}">
              <span class="era-dot" aria-hidden="true"></span>
              <span>${escapeHtml(periodMeta.label)} · ${escapeHtml(item.dateLabel)}</span>
            </span>
          </div>

          <div class="byte-card-body">
            <div class="card-kicker">
              <span class="card-theme">${escapeHtml(item.theme)}</span>
              <span aria-hidden="true">·</span>
              <span>${escapeHtml(item.subEra)}</span>
            </div>

            <h2 class="card-hook">${escapeHtml(item.hook)}</h2>
            <p class="card-summary">${escapeHtml(item.shortByte)}</p>

            <div class="card-footer">
              <div class="card-tags">
                ${visibleTags
                  .map(
                    (tag) =>
                      `<button type="button" class="tag-mini" data-card-culture="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`
                  )
                  .join("")}
              </div>
              <span class="card-read-cue">Read &rarr;</span>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderAll() {
  renderPeriodFilters();
  renderThemeFilters();
  renderCultureFilters();
  renderGrid();
}

function resetFilters() {
  state.period = "all";
  state.theme = "all";
  state.culture = "all";
  state.query = "";
  els.searchInput.value = "";
  renderAll();
}

/* --------------------------------------------------------------------------
   Byte Reader Modal & Hash Routing (#byte/<id>)
   -------------------------------------------------------------------------- */
function getCurrentListForNavigation() {
  const filtered = getFilteredBytes();
  if (filtered.some((b) => b.id === state.activeByteId)) {
    return filtered;
  }
  return state.bytes;
}

function openByte(byteId, updateHash = true) {
  const item = state.bytes.find((b) => b.id === byteId);
  if (!item) return;

  state.activeByteId = item.id;
  const periodMeta = getPeriodMeta(item.period);
  const navList = getCurrentListForNavigation();
  const idx = navList.findIndex((b) => b.id === item.id);

  els.readerPosition.textContent = `${idx + 1} / ${navList.length}`;
  els.readerPrev.disabled = navList.length <= 1;
  els.readerNext.disabled = navList.length <= 1;

  els.readerMedia.innerHTML = buildMediaHtml(item);
  els.readerMetaRow.innerHTML = `
    <span class="meta-badge" style="--era-color: ${escapeHtml(periodMeta.accent)}">
      <span class="era-dot" aria-hidden="true"></span>
      <span>${escapeHtml(periodMeta.label)} · ${escapeHtml(item.subEra)}</span>
    </span>
    <span class="meta-badge">${escapeHtml(item.dateLabel)}</span>
    <span class="meta-badge meta-badge--theme">${escapeHtml(item.theme)}</span>
  `;

  els.readerHook.textContent = item.hook;
  els.readerTitle.textContent = item.title;
  els.readerToday.textContent = item.today;
  els.readerShortByte.textContent = item.shortByte;

  const moreParagraphs = item.moreInfo || [];
  els.readerMoreSection.hidden = moreParagraphs.length === 0;
  els.readerMoreInfo.innerHTML = moreParagraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");

  const terms = item.keyTerms || [];
  els.readerTermsSection.hidden = terms.length === 0;
  els.readerTerms.innerHTML = terms
    .map(
      (t) => `
      <div class="term-item">
        <dt>${escapeHtml(t.term)}</dt>
        <dd>${escapeHtml(t.meaning)}</dd>
      </div>
    `
    )
    .join("");

  const tagButtons = [
    `<button type="button" class="filter-pill" data-jump-period="${escapeHtml(item.period)}">${escapeHtml(periodMeta.label)} Period</button>`,
    `<button type="button" class="filter-pill" data-jump-theme="${escapeHtml(item.theme)}">${escapeHtml(item.theme)}</button>`,
    ...(item.cultureTags || []).map(
      (tag) => `<button type="button" class="filter-pill" data-jump-culture="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`
    ),
  ];
  els.readerTags.innerHTML = tagButtons.join("");

  const sources = item.sources || [];
  els.readerSourcesSection.hidden = sources.length === 0;
  els.readerSources.innerHTML = sources.map((s) => `<li>${escapeHtml(s)}</li>`).join("");

  // Find connected threads (explicit relatedIds + fallback shared theme/culture)
  const explicitRelated = (item.relatedIds || [])
    .map((id) => state.bytes.find((b) => b.id === id))
    .filter(Boolean);

  const fallbackRelated = state.bytes.filter(
    (b) =>
      b.id !== item.id &&
      !explicitRelated.some((r) => r.id === b.id) &&
      (b.theme === item.theme || (b.cultureTags || []).some((t) => (item.cultureTags || []).includes(t)))
  );

  const related = [...explicitRelated, ...fallbackRelated].slice(0, 3);
  els.readerRelatedSection.hidden = related.length === 0;
  els.readerRelated.innerHTML = related
    .map((r) => {
      const rPeriod = getPeriodMeta(r.period);
      return `
        <button type="button" class="related-card" data-open-related="${escapeHtml(r.id)}">
          <span class="related-card-meta">${escapeHtml(rPeriod.label)} · ${escapeHtml(r.theme)}</span>
          <span class="related-card-hook">${escapeHtml(r.hook)}</span>
        </button>
      `;
    })
    .join("");

  els.readerBackdrop.hidden = false;
  document.body.classList.add("modal-open");
  els.readerScroll.scrollTop = 0;
  els.readerDialog.focus();

  if (updateHash) {
    const targetHash = `#byte/${encodeURIComponent(item.id)}`;
    if (window.location.hash !== targetHash) {
      history.pushState(null, "", targetHash);
    }
  }
}

function closeByte(updateHash = true) {
  if (!state.activeByteId) return;
  state.activeByteId = null;
  els.readerBackdrop.hidden = true;
  document.body.classList.remove("modal-open");

  if (updateHash && window.location.hash.startsWith("#byte/")) {
    history.pushState(null, "", window.location.pathname + window.location.search);
  }
}

function stepByte(delta) {
  if (!state.activeByteId) return;
  const navList = getCurrentListForNavigation();
  if (navList.length <= 1) return;
  const currentIdx = navList.findIndex((b) => b.id === state.activeByteId);
  const nextIdx = (currentIdx + delta + navList.length) % navList.length;
  openByte(navList[nextIdx].id);
}

function syncFromHash() {
  const match = window.location.hash.match(/^#byte\/(.+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (state.bytes.some((b) => b.id === id)) {
      openByte(id, false);
      return;
    }
  }
  closeByte(false);
}

/* --------------------------------------------------------------------------
   Event Listeners
   -------------------------------------------------------------------------- */
function bindEvents() {
  els.periodFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-period]");
    if (!btn) return;
    state.period = btn.dataset.period;
    renderAll();
  });

  els.themeFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-theme]");
    if (!btn) return;
    state.theme = btn.dataset.theme;
    renderAll();
  });

  els.cultureFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-culture]");
    if (!btn) return;
    state.culture = btn.dataset.culture;
    renderAll();
  });

  els.toggleCulturesBtn.addEventListener("click", () => {
    state.culturesExpanded = !state.culturesExpanded;
    renderCultureFilters();
  });

  els.searchInput.addEventListener("input", (e) => {
    state.query = e.target.value;
    renderGrid();
  });

  els.activeChips.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-filter]");
    if (!btn) return;
    const kind = btn.dataset.removeFilter;
    if (kind === "period") state.period = "all";
    if (kind === "theme") state.theme = "all";
    if (kind === "culture") state.culture = "all";
    if (kind === "query") {
      state.query = "";
      els.searchInput.value = "";
    }
    renderAll();
  });

  els.clearFiltersBtn.addEventListener("click", resetFilters);
  els.emptyResetBtn.addEventListener("click", resetFilters);
  els.brandReset.addEventListener("click", (e) => {
    e.preventDefault();
    resetFilters();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  els.randomByteBtn.addEventListener("click", () => {
    const pool = getFilteredBytes();
    const source = pool.length > 0 ? pool : state.bytes;
    if (source.length === 0) return;
    const choice = source[Math.floor(Math.random() * source.length)];
    openByte(choice.id);
  });

  // Card clicks & tag pivots
  els.byteGrid.addEventListener("click", (e) => {
    const cultureBtn = e.target.closest("[data-card-culture]");
    if (cultureBtn) {
      e.stopPropagation();
      state.culture = cultureBtn.dataset.cardCulture;
      renderAll();
      return;
    }
    const card = e.target.closest("[data-byte-id]");
    if (card) {
      openByte(card.dataset.byteId);
    }
  });

  els.byteGrid.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest("[data-byte-id]");
    if (card && !e.target.closest("button")) {
      e.preventDefault();
      openByte(card.dataset.byteId);
    }
  });

  // Reader modal interactions
  els.readerClose.addEventListener("click", () => closeByte());
  els.readerBackdrop.addEventListener("click", (e) => {
    if (e.target === els.readerBackdrop) closeByte();
  });
  els.readerPrev.addEventListener("click", () => stepByte(-1));
  els.readerNext.addEventListener("click", () => stepByte(1));

  els.readerCopyLink.addEventListener("click", async () => {
    const url = window.location.href;
    const label = els.readerCopyLink.querySelector("span");
    try {
      await navigator.clipboard.writeText(url);
      label.textContent = "Copied!";
    } catch {
      label.textContent = "Copy URL from bar";
    }
    setTimeout(() => {
      label.textContent = "Share link";
    }, 1800);
  });

  els.readerTags.addEventListener("click", (e) => {
    const periodBtn = e.target.closest("[data-jump-period]");
    const themeBtn = e.target.closest("[data-jump-theme]");
    const cultureBtn = e.target.closest("[data-jump-culture]");
    if (!periodBtn && !themeBtn && !cultureBtn) return;

    resetFilters();
    if (periodBtn) state.period = periodBtn.dataset.jumpPeriod;
    if (themeBtn) state.theme = themeBtn.dataset.jumpTheme;
    if (cultureBtn) state.culture = cultureBtn.dataset.jumpCulture;
    closeByte();
    renderAll();
  });

  els.readerRelated.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-open-related]");
    if (btn) openByte(btn.dataset.openRelated);
  });

  // Global keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (state.activeByteId) {
      if (e.key === "Escape") closeByte();
      if (e.key === "ArrowLeft") stepByte(-1);
      if (e.key === "ArrowRight") stepByte(1);
      return;
    }

    if (e.key === "/" && document.activeElement !== els.searchInput) {
      e.preventDefault();
      els.searchInput.focus();
    }
  });

  window.addEventListener("hashchange", syncFromHash);
}

async function init() {
  try {
    const response = await fetch("data/bytes.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    state.meta = payload.meta;
    state.bytes = payload.bytes || [];

    renderStats();
    renderAll();
    bindEvents();
    syncFromHash();
  } catch (err) {
    els.resultsCount.textContent = "Could not load data/bytes.json.";
    els.byteGrid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3>Unable to load the archive</h3>
        <p>If you opened <code>index.html</code> directly from disk, browsers block <code>fetch()</code> on <code>file://</code> URLs. Run a tiny local server (e.g. <code>python3 -m http.server</code>) or publish to GitHub Pages.</p>
      </div>
    `;
    console.error("Failed to initialize Sutra:", err);
  }
}

init();
