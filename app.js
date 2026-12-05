/**
 * Sutra — Everyday India, Traced Back in Time
 * Zero-dependency vanilla ES module powering filtering, search, hash routing,
 * and the reader modal directly from data/bytes.json.
 */

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const SAFE_IMAGE_PATH_RE = /^[a-zA-Z0-9._/-]+$/;

const state = {
  meta: null,
  bytes: [],
  period: "all",
  theme: "all",
  tag: "all",
  query: "",
  activeByteId: null,
  tagsExpanded: false,
};

const els = {
  heroStats: document.getElementById("hero-stats"),
  periodFilters: document.getElementById("period-filters"),
  periodSummary: document.getElementById("period-summary"),
  themeFilters: document.getElementById("theme-filters"),
  tagFilters: document.getElementById("culture-filters"),
  toggleTagsBtn: document.getElementById("toggle-cultures-btn"),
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
  readerExplanation: document.getElementById("reader-explanation"),
  readerTags: document.getElementById("reader-tags"),
};

function el(tagName, className, text) {
  const node = document.createElement(tagName);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function safeAccent(color) {
  return typeof color === "string" && HEX_COLOR_RE.test(color) ? color : "#D49A52";
}

function safeImagePath(path) {
  if (typeof path !== "string") return null;
  if (!SAFE_IMAGE_PATH_RE.test(path)) return null;
  if (path.startsWith("/") || path.includes("..")) return null;
  return path;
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

function getAllTagsWithCounts() {
  const counts = new Map();
  for (const item of state.bytes) {
    for (const tag of item.tags || []) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function matchesSearch(item, q) {
  if (!q) return true;
  const periodLabel = getPeriodMeta(item.period).label;
  const haystack = [
    item.question,
    item.explanation,
    item.dateLabel,
    item.theme,
    periodLabel,
    ...(item.tags || []),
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
    if (state.tag !== "all" && !(item.tags || []).includes(state.tag)) return false;
    return matchesSearch(item, q);
  });
}

function renderStats() {
  const stats = [
    { value: state.bytes.length, label: "Bytes" },
    { value: state.meta.periods.length, label: "Periods" },
    { value: getAllThemes().length, label: "Themes" },
    { value: getAllTagsWithCounts().length, label: "Tags" },
  ];

  const nodes = stats.map(({ value, label }) => {
    const wrap = el("div", "stat-item");
    wrap.append(el("span", "stat-value", value), el("span", "stat-label", label));
    return wrap;
  });
  els.heroStats.replaceChildren(...nodes);
}

function buildPeriodButton({ id, label, count, span, accent, active }) {
  const btn = el("button", `period-btn${active ? " is-active" : ""}`);
  btn.type = "button";
  btn.dataset.period = id;
  btn.style.setProperty("--period-accent", safeAccent(accent));

  const top = el("span", "period-top");
  top.append(el("span", "period-name", label), el("span", "period-count", count));
  btn.append(top, el("span", "period-span", span));
  return btn;
}

function renderPeriodFilters() {
  const counts = new Map();
  for (const item of state.bytes) {
    counts.set(item.period, (counts.get(item.period) || 0) + 1);
  }

  const buttons = [
    buildPeriodButton({
      id: "all",
      label: "All Periods",
      count: state.bytes.length,
      span: "~3300 BCE – Present",
      accent: "#D49A52",
      active: state.period === "all",
    }),
    ...state.meta.periods.map((period) =>
      buildPeriodButton({
        id: period.id,
        label: period.label,
        count: counts.get(period.id) || 0,
        span: period.span,
        accent: period.accent,
        active: state.period === period.id,
      })
    ),
  ];

  els.periodFilters.replaceChildren(...buttons);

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

  const allBtn = el("button", `filter-pill${state.theme === "all" ? " is-active" : ""}`, "All Themes");
  allBtn.type = "button";
  allBtn.dataset.theme = "all";

  const themeBtns = themes.map((theme) => {
    const btn = el("button", `filter-pill${state.theme === theme ? " is-active" : ""}`);
    btn.type = "button";
    btn.dataset.theme = theme;
    btn.append(el("span", "", theme), el("span", "filter-pill-count", counts.get(theme) || 0));
    return btn;
  });

  els.themeFilters.replaceChildren(allBtn, ...themeBtns);
}

function renderTagFilters() {
  const tags = getAllTagsWithCounts();

  const allBtn = el("button", `filter-pill${state.tag === "all" ? " is-active" : ""}`, "All Tags");
  allBtn.type = "button";
  allBtn.dataset.tag = "all";

  const tagBtns = tags.map(([tag, count]) => {
    const btn = el("button", `filter-pill${state.tag === tag ? " is-active" : ""}`);
    btn.type = "button";
    btn.dataset.tag = tag;
    btn.append(el("span", "", tag), el("span", "filter-pill-count", count));
    return btn;
  });

  els.tagFilters.replaceChildren(allBtn, ...tagBtns);
  els.tagFilters.classList.toggle("is-expanded", state.tagsExpanded);

  const hasOverflow = tags.length + 1 > 8;
  els.toggleTagsBtn.hidden = !hasOverflow;
  els.toggleTagsBtn.textContent = state.tagsExpanded ? "Show fewer" : `Show all (${tags.length})`;
  els.toggleTagsBtn.setAttribute("aria-expanded", String(state.tagsExpanded));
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
  if (state.tag !== "all") {
    chips.push({ kind: "tag", label: `Tag: ${state.tag}` });
  }
  if (state.query.trim()) {
    chips.push({ kind: "query", label: `Search: "${state.query.trim()}"` });
  }

  const chipNodes = chips.map((chip) => {
    const span = el("span", "active-chip");
    const removeBtn = el("button", "", "\u00d7");
    removeBtn.type = "button";
    removeBtn.dataset.removeFilter = chip.kind;
    removeBtn.setAttribute("aria-label", `Remove ${chip.label}`);
    span.append(el("span", "", chip.label), removeBtn);
    return span;
  });

  els.activeChips.replaceChildren(...chipNodes);
  els.clearFiltersBtn.hidden = chips.length === 0;
}

function buildMediaNode(item) {
  const src = safeImagePath(item.image);
  if (!src) {
    const fallback = el("div", "media-fallback");
    fallback.append(el("span", "media-fallback-era", getPeriodMeta(item.period).label));
    return fallback;
  }
  const img = document.createElement("img");
  img.src = src;
  img.alt = item.imageAlt || item.question || "";
  img.loading = "lazy";
  return img;
}

function buildEraDot() {
  const dot = el("span", "era-dot");
  dot.setAttribute("aria-hidden", "true");
  return dot;
}

function renderGrid() {
  const filtered = getFilteredBytes();
  renderActiveStatus(filtered.length);

  if (filtered.length === 0) {
    els.byteGrid.replaceChildren();
    els.emptyState.hidden = false;
    return;
  }

  els.emptyState.hidden = true;
  const cards = filtered.map((item) => {
    const periodMeta = getPeriodMeta(item.period);
    const article = el("article", "byte-card");
    article.dataset.byteId = item.id;
    article.tabIndex = 0;
    article.setAttribute("role", "button");
    article.setAttribute("aria-label", `Open byte: ${item.question}`);

    const media = el("div", "byte-card-media");
    media.append(buildMediaNode(item));

    const badge = el("span", "card-era-badge");
    badge.style.setProperty("--era-color", safeAccent(periodMeta.accent));
    const badgeLabel = item.dateLabel ? `${periodMeta.label} \u00b7 ${item.dateLabel}` : periodMeta.label;
    badge.append(buildEraDot(), el("span", "", badgeLabel));
    media.append(badge);

    const body = el("div", "byte-card-body");

    if (item.theme) {
      const kicker = el("div", "card-kicker");
      kicker.append(el("span", "card-theme", item.theme));
      body.append(kicker);
    }

    body.append(
      el("h2", "card-hook", item.question),
      el("p", "card-summary", item.explanation)
    );

    const footer = el("div", "card-footer");
    const tagsWrap = el("div", "card-tags");
    for (const tag of item.tags || []) {
      const tagBtn = el("button", "tag-mini", tag);
      tagBtn.type = "button";
      tagBtn.dataset.cardTag = tag;
      tagsWrap.append(tagBtn);
    }
    footer.append(tagsWrap, el("span", "card-read-cue", "Focus \u2192"));
    body.append(footer);

    article.append(media, body);
    return article;
  });

  els.byteGrid.replaceChildren(...cards);
}

function renderAll() {
  renderPeriodFilters();
  renderThemeFilters();
  renderTagFilters();
  renderGrid();
}

function resetFilters() {
  state.period = "all";
  state.theme = "all";
  state.tag = "all";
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

  els.readerMedia.replaceChildren(buildMediaNode(item));

  const metaNodes = [];
  const periodBadge = el("span", "meta-badge");
  periodBadge.style.setProperty("--era-color", safeAccent(periodMeta.accent));
  periodBadge.append(buildEraDot(), el("span", "", periodMeta.label));
  metaNodes.push(periodBadge);

  if (item.dateLabel) {
    metaNodes.push(el("span", "meta-badge", item.dateLabel));
  }
  if (item.theme) {
    metaNodes.push(el("span", "meta-badge meta-badge--theme", item.theme));
  }
  els.readerMetaRow.replaceChildren(...metaNodes);

  els.readerHook.textContent = item.question;
  els.readerExplanation.textContent = item.explanation;

  const tagButtons = [];
  const jumpPeriod = el("button", "filter-pill", `${periodMeta.label} Period`);
  jumpPeriod.type = "button";
  jumpPeriod.dataset.jumpPeriod = item.period;
  tagButtons.push(jumpPeriod);

  if (item.theme) {
    const jumpTheme = el("button", "filter-pill", item.theme);
    jumpTheme.type = "button";
    jumpTheme.dataset.jumpTheme = item.theme;
    tagButtons.push(jumpTheme);
  }

  for (const tag of item.tags || []) {
    const jumpTag = el("button", "filter-pill", tag);
    jumpTag.type = "button";
    jumpTag.dataset.jumpTag = tag;
    tagButtons.push(jumpTag);
  }
  els.readerTags.replaceChildren(...tagButtons);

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
    let id = "";
    try {
      id = decodeURIComponent(match[1]);
    } catch {
      closeByte(false);
      return;
    }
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

  els.tagFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tag]");
    if (!btn) return;
    state.tag = btn.dataset.tag;
    renderAll();
  });

  els.toggleTagsBtn.addEventListener("click", () => {
    state.tagsExpanded = !state.tagsExpanded;
    renderTagFilters();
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
    if (kind === "tag") state.tag = "all";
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
    const tagBtn = e.target.closest("[data-card-tag]");
    if (tagBtn) {
      e.stopPropagation();
      state.tag = tagBtn.dataset.cardTag;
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
    const tagBtn = e.target.closest("[data-jump-tag]");
    if (!periodBtn && !themeBtn && !tagBtn) return;

    resetFilters();
    if (periodBtn) state.period = periodBtn.dataset.jumpPeriod;
    if (themeBtn) state.theme = themeBtn.dataset.jumpTheme;
    if (tagBtn) state.tag = tagBtn.dataset.jumpTag;
    closeByte();
    renderAll();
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

function renderLoadError() {
  els.resultsCount.textContent = "Could not load data/bytes.json.";
  const box = el("div", "empty-state empty-state--full");
  box.append(el("h3", "", "Unable to load the archive"));

  const msg = document.createElement("p");
  msg.append(
    "If you opened ",
    el("code", "", "index.html"),
    " directly from disk, browsers block ",
    el("code", "", "fetch()"),
    " on ",
    el("code", "", "file://"),
    " URLs. Run ",
    el("code", "", "python3 server.py"),
    " and open http://127.0.0.1:8080."
  );
  box.append(msg);
  els.byteGrid.replaceChildren(box);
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
  } catch {
    renderLoadError();
  }
}

init();
