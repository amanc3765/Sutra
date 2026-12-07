/**
 * Safe DOM helpers and shared UI primitive builders.
 * All rendering uses createElement and textContent exclusively.
 */

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
export const DEFAULT_ACCENT = "#D49A52";

export function el(tagName, className, text) {
  const node = document.createElement(tagName);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

export function safeAccent(color) {
  return typeof color === "string" && HEX_COLOR_RE.test(color) ? color : DEFAULT_ACCENT;
}

export function buildEraDot() {
  const dot = el("span", "era-dot");
  dot.setAttribute("aria-hidden", "true");
  return dot;
}

/**
 * Build the 3 category pills (Period, Sub-Period, Theme) for either
 * a grid card ("card") or the focus reader modal ("reader").
 */
export function buildThreePills(item, periodMeta, variant) {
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

export function getElements() {
  return {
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

    // Focus reader modal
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
}
