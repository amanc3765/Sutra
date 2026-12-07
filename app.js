/**
 * Sutra — Everyday India, Traced Back in Time
 * Zero-dependency vanilla ES module powering text-only history bytes,
 * 3-pill filtering (Period, Sub-Period, Theme), search, hash routing,
 * and the reader modal directly from data/bytes.json.
 */

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

const MEDIEVAL_SECTION_ORDER = [
  "Delhi Sultanate",
  "Mughal Empire",
  "Rajput",
  "Maritime Trade",
  "Sikh",
  "Maratha",
];

const MEDIEVAL_SECTION_META = {
  "Delhi Sultanate": { span: "1206 – 1526 CE", major: true },
  "Mughal Empire": { span: "1526 – 1750 CE", major: true },
  Rajput: { span: "~6th – 12th c. CE", major: false },
  "Maritime Trade": { span: "~1st – 13th c. CE", major: false },
  Sikh: { span: "~15th – 17th c. CE", major: false },
  Maratha: { span: "~17th – 18th c. CE", major: false },
};

const state = {
  meta: null,
  bytes: [],
  period: "all",
  subPeriod: "all",
  theme: "all",
  query: "",
  activeByteId: null,
  subPeriodsExpanded: false,
};

const els = {
  heroStats: document.getElementById("hero-stats"),
  periodFilters: document.getElementById("period-filters"),
  periodSummary: document.getElementById("period-summary"),
  subPeriodFilters: document.getElementById("subperiod-filters"),
  toggleSubPeriodsBtn: document.getElementById("toggle-subperiods-btn"),
  themeFilters: document.getElementById("theme-filters"),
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
  readerDate: document.getElementById("reader-date"),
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

function getAllSubPeriods(periodFilter = "all") {
  const configured = state.meta?.subPeriods || [];
  const source =
    periodFilter === "all"
      ? state.bytes
      : state.bytes.filter((b) => b.period === periodFilter);
  const present = new Set(source.map((b) => b.subPeriod).filter(Boolean));
  if (periodFilter === "all") {
    return [...new Set([...configured, ...present])];
  }
  const ordered = configured.filter((sp) => present.has(sp));
  const extras = [...present].filter((sp) => !configured.includes(sp));
  return [...ordered, ...extras];
}

function getAllThemes() {
  const configured = state.meta?.themes || [];
  const discovered = state.bytes.map((b) => b.theme).filter(Boolean);
  return [...new Set([...configured, ...discovered])];
}

function matchesSearch(item, q) {
  if (!q) return true;
  const periodLabel = getPeriodMeta(item.period).label;
  const haystack = [
    item.question,
    item.explanation,
    item.dateLabel,
    periodLabel,
    item.subPeriod,
    item.theme,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

function getFilteredBytes() {
  const q = state.query.trim().toLowerCase();
  return state.bytes.filter((item) => {
    if (state.period !== "all" && item.period !== state.period) return false;
    if (state.subPeriod !== "all" && item.subPeriod !== state.subPeriod) return false;
    if (state.theme !== "all" && item.theme !== state.theme) return false;
    return matchesSearch(item, q);
  });
}

function renderStats() {
  const stats = [
    { value: state.bytes.length, label: "Bytes" },
    { value: state.meta.periods.length, label: "Periods" },
    { value: getAllSubPeriods().length, label: "Sub-Periods" },
    { value: getAllThemes().length, label: "Themes" },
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

function renderSubPeriodFilters() {
  const subPeriods = getAllSubPeriods(state.period);
  const source =
    state.period === "all"
      ? state.bytes
      : state.bytes.filter((b) => b.period === state.period);
  const counts = new Map();
  for (const item of source) {
    if (item.subPeriod) {
      counts.set(item.subPeriod, (counts.get(item.subPeriod) || 0) + 1);
    }
  }

  const allBtn = el(
    "button",
    `filter-pill${state.subPeriod === "all" ? " is-active" : ""}`,
    "All Sub-Periods"
  );
  allBtn.type = "button";
  allBtn.dataset.subperiod = "all";

  const subBtns = subPeriods.map((sub) => {
    const btn = el("button", `filter-pill${state.subPeriod === sub ? " is-active" : ""}`);
    btn.type = "button";
    btn.dataset.subperiod = sub;
    btn.append(el("span", "", sub), el("span", "filter-pill-count", counts.get(sub) || 0));
    return btn;
  });

  els.subPeriodFilters.replaceChildren(allBtn, ...subBtns);
  els.subPeriodFilters.classList.toggle("is-expanded", state.subPeriodsExpanded);

  const hasOverflow = subPeriods.length > 10;
  els.toggleSubPeriodsBtn.hidden = !hasOverflow;
  els.toggleSubPeriodsBtn.textContent = state.subPeriodsExpanded
    ? "Show fewer"
    : `Show all (${subPeriods.length})`;
  els.toggleSubPeriodsBtn.setAttribute("aria-expanded", String(state.subPeriodsExpanded));
}

function renderThemeFilters() {
  const themes = getAllThemes();
  const counts = new Map();
  for (const item of state.bytes) {
    if (item.theme) {
      counts.set(item.theme, (counts.get(item.theme) || 0) + 1);
    }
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
  if (state.subPeriod !== "all") {
    chips.push({ kind: "subPeriod", label: `Sub-Period: ${state.subPeriod}` });
  }
  if (state.theme !== "all") {
    chips.push({ kind: "theme", label: `Theme: ${state.theme}` });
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

function buildEraDot() {
  const dot = el("span", "era-dot");
  dot.setAttribute("aria-hidden", "true");
  return dot;
}

function buildThreePills(item, periodMeta, variant) {
  const isCard = variant === "card";
  const base = isCard ? "tag-mini" : "filter-pill";
  const accent = safeAccent(periodMeta.accent);
  const pills = [];

  const periodPill = el("button", `${base} ${base}--period`);
  periodPill.type = "button";
  periodPill.style.setProperty("--era-color", accent);
  periodPill.dataset[isCard ? "cardPeriod" : "jumpPeriod"] = item.period;
  periodPill.title = `Filter by period: ${periodMeta.label}`;
  periodPill.append(buildEraDot(), el("span", "", periodMeta.label));
  pills.push(periodPill);

  if (item.subPeriod) {
    const subPill = el("button", `${base} ${base}--subperiod`, item.subPeriod);
    subPill.type = "button";
    subPill.dataset[isCard ? "cardSubperiod" : "jumpSubperiod"] = item.subPeriod;
    subPill.title = `Filter by sub-period: ${item.subPeriod}`;
    pills.push(subPill);
  }

  if (item.theme) {
    const themePill = el("button", `${base} ${base}--theme`, item.theme);
    themePill.type = "button";
    themePill.dataset[isCard ? "cardTheme" : "jumpTheme"] = item.theme;
    themePill.title = `Filter by theme: ${item.theme}`;
    pills.push(themePill);
  }

  return pills;
}

function buildByteCard(item) {
  const periodMeta = getPeriodMeta(item.period);
  const article = el("article", "byte-card byte-card--text");
  article.dataset.byteId = item.id;
  article.style.setProperty("--era-color", safeAccent(periodMeta.accent));
  article.tabIndex = 0;
  article.setAttribute("role", "button");
  article.setAttribute("aria-label", `Open byte: ${item.question}`);

  const body = el("div", "byte-card-body");

  if (item.dateLabel) {
    body.append(el("p", "card-date", item.dateLabel));
  }

  body.append(
    el("h2", "card-hook", item.question),
    el("p", "card-summary", item.explanation)
  );

  const footer = el("div", "card-footer");
  const pillsWrap = el("div", "card-tags");
  pillsWrap.append(...buildThreePills(item, periodMeta, "card"));
  footer.append(pillsWrap, el("span", "card-read-cue", "Focus \u2192"));
  body.append(footer);

  article.append(body);
  return article;
}

function buildSectionBlock({ kicker, title, span, accent, items }) {
  const section = el("section", "byte-section");
  section.style.setProperty("--era-color", safeAccent(accent));

  const header = el("div", "byte-section-header");
  const headingWrap = el("div", "byte-section-heading");

  if (kicker) {
    const kickerEl = el("span", "byte-section-kicker");
    kickerEl.append(buildEraDot(), el("span", "", kicker));
    headingWrap.append(kickerEl);
  }

  headingWrap.append(el("h2", "byte-section-title", title));

  const countLabel = `${items.length} ${items.length === 1 ? "byte" : "bytes"}`;
  const metaText = span ? `${span} \u00b7 ${countLabel}` : countLabel;
  header.append(headingWrap, el("span", "byte-section-meta", metaText));

  const grid = el("div", "byte-section-grid");
  grid.append(...items.map(buildByteCard));

  section.append(header, grid);
  return section;
}

function groupMedievalBytes(items) {
  const buckets = new Map();
  for (const item of items) {
    const key = item.subPeriod || "Other";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }

  const orderedKeys = [
    ...MEDIEVAL_SECTION_ORDER.filter((k) => buckets.has(k)),
    ...[...buckets.keys()].filter((k) => !MEDIEVAL_SECTION_ORDER.includes(k)),
  ];

  const medievalMeta = getPeriodMeta("medieval");
  return orderedKeys.map((key) => {
    const info = MEDIEVAL_SECTION_META[key];
    return {
      kicker: info?.major ? "Medieval \u00b7 Major Era" : "Medieval",
      title: key,
      span: info?.span || "",
      accent: medievalMeta.accent,
      items: buckets.get(key),
    };
  });
}

function buildGroupedSections(filtered) {
  if (state.period === "medieval") {
    return groupMedievalBytes(filtered);
  }

  if (state.period === "all" && state.subPeriod === "all") {
    const sections = [];
    for (const period of state.meta.periods) {
      const pItems = filtered.filter((b) => b.period === period.id);
      if (pItems.length === 0) continue;
      if (period.id === "medieval") {
        sections.push(...groupMedievalBytes(pItems));
      } else {
        sections.push({
          kicker: "Period",
          title: period.label,
          span: period.span,
          accent: period.accent,
          items: pItems,
        });
      }
    }
    return sections;
  }

  return null;
}

function renderGrid() {
  const filtered = getFilteredBytes();
  renderActiveStatus(filtered.length);

  if (filtered.length === 0) {
    els.byteGrid.classList.remove("byte-grid--grouped");
    els.byteGrid.replaceChildren();
    els.emptyState.hidden = false;
    return;
  }

  els.emptyState.hidden = true;
  const sections = buildGroupedSections(filtered);

  if (sections && sections.length > 0) {
    els.byteGrid.classList.add("byte-grid--grouped");
    const fragmentNodes = [];
    sections.forEach((sec, index) => {
      if (index > 0) {
        fragmentNodes.push(el("hr", "byte-section-divider"));
      }
      fragmentNodes.push(buildSectionBlock(sec));
    });
    els.byteGrid.replaceChildren(...fragmentNodes);
    return;
  }

  els.byteGrid.classList.remove("byte-grid--grouped");
  els.byteGrid.replaceChildren(...filtered.map(buildByteCard));
}

function renderAll() {
  renderPeriodFilters();
  renderSubPeriodFilters();
  renderThemeFilters();
  renderGrid();
}

function resetFilters() {
  state.period = "all";
  state.subPeriod = "all";
  state.theme = "all";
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

  els.readerDialog.style.setProperty("--era-color", safeAccent(periodMeta.accent));
  els.readerPosition.textContent = `${idx + 1} / ${navList.length}`;
  els.readerPrev.disabled = navList.length <= 1;
  els.readerNext.disabled = navList.length <= 1;

  els.readerDate.textContent = item.dateLabel || "";
  els.readerDate.hidden = !item.dateLabel;
  els.readerHook.textContent = item.question;
  els.readerExplanation.textContent = item.explanation;

  els.readerTags.replaceChildren(...buildThreePills(item, periodMeta, "reader"));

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
    if (
      state.subPeriod !== "all" &&
      !getAllSubPeriods(state.period).includes(state.subPeriod)
    ) {
      state.subPeriod = "all";
    }
    renderAll();
  });

  els.subPeriodFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-subperiod]");
    if (!btn) return;
    state.subPeriod = btn.dataset.subperiod;
    renderAll();
  });

  els.toggleSubPeriodsBtn.addEventListener("click", () => {
    state.subPeriodsExpanded = !state.subPeriodsExpanded;
    renderSubPeriodFilters();
  });

  els.themeFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-theme]");
    if (!btn) return;
    state.theme = btn.dataset.theme;
    renderAll();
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
    if (kind === "subPeriod") state.subPeriod = "all";
    if (kind === "theme") state.theme = "all";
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

  // Card clicks & 3-pill pivots
  els.byteGrid.addEventListener("click", (e) => {
    const periodBtn = e.target.closest("[data-card-period]");
    if (periodBtn) {
      e.stopPropagation();
      state.period = periodBtn.dataset.cardPeriod;
      if (
        state.subPeriod !== "all" &&
        !getAllSubPeriods(state.period).includes(state.subPeriod)
      ) {
        state.subPeriod = "all";
      }
      renderAll();
      return;
    }
    const subBtn = e.target.closest("[data-card-subperiod]");
    if (subBtn) {
      e.stopPropagation();
      state.subPeriod = subBtn.dataset.cardSubperiod;
      renderAll();
      return;
    }
    const themeBtn = e.target.closest("[data-card-theme]");
    if (themeBtn) {
      e.stopPropagation();
      state.theme = themeBtn.dataset.cardTheme;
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
    const subBtn = e.target.closest("[data-jump-subperiod]");
    const themeBtn = e.target.closest("[data-jump-theme]");
    if (!periodBtn && !subBtn && !themeBtn) return;

    resetFilters();
    if (periodBtn) state.period = periodBtn.dataset.jumpPeriod;
    if (subBtn) state.subPeriod = subBtn.dataset.jumpSubperiod;
    if (themeBtn) state.theme = themeBtn.dataset.jumpTheme;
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
