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
    // Header & navigation tabs
    brandReset: document.getElementById("brand-reset"),
    tabBytesBtn: document.getElementById("tab-bytes-btn"),
    tabNotesBtn: document.getElementById("tab-notes-btn"),
    tabNotesCount: document.getElementById("tab-notes-count"),
    searchInput: document.getElementById("search-input"),
    addNoteHeaderBtn: document.getElementById("add-note-header-btn"),
    randomByteBtn: document.getElementById("random-byte-btn"),

    // Bytes view
    bytesView: document.getElementById("bytes-view"),
    heroStats: document.getElementById("hero-stats"),
    periodFilters: document.getElementById("period-filters"),
    periodSummary: document.getElementById("period-summary"),
    subPeriodFilters: document.getElementById("subperiod-filters"),
    toggleSubPeriodsBtn: document.getElementById("toggle-subperiods-btn"),
    themeFilters: document.getElementById("theme-filters"),
    resultsCount: document.getElementById("results-count"),
    activeChips: document.getElementById("active-chips"),
    clearFiltersBtn: document.getElementById("clear-filters-btn"),
    emptyResetBtn: document.getElementById("empty-reset-btn"),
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

    // Notes view
    notesView: document.getElementById("notes-view"),
    notesStats: document.getElementById("notes-stats"),
    notesStorageBadge: document.getElementById("notes-storage-badge"),
    notesHeroAddBtn: document.getElementById("notes-hero-add-btn"),
    notesPeriodFilters: document.getElementById("notes-period-filters"),
    notesPeriodSummary: document.getElementById("notes-period-summary"),
    notesCategoryFilters: document.getElementById("notes-category-filters"),
    notesNewCategoryInput: document.getElementById("notes-new-category-input"),
    notesAddCategoryBtn: document.getElementById("notes-add-category-btn"),
    notesResultsCount: document.getElementById("notes-results-count"),
    notesActiveChips: document.getElementById("notes-active-chips"),
    notesClearFiltersBtn: document.getElementById("notes-clear-filters-btn"),
    notesGrid: document.getElementById("notes-grid"),
    notesEmptyState: document.getElementById("notes-empty-state"),
    notesEmptyTitle: document.getElementById("notes-empty-title"),
    notesEmptyDesc: document.getElementById("notes-empty-desc"),
    notesEmptyActionBtn: document.getElementById("notes-empty-action-btn"),

    // Note Focus Reader Modal
    noteReaderBackdrop: document.getElementById("note-reader-backdrop"),
    noteReaderDialog: document.getElementById("note-reader-dialog"),
    noteReaderScroll: document.getElementById("note-reader-scroll"),
    noteReaderPrev: document.getElementById("note-reader-prev"),
    noteReaderNext: document.getElementById("note-reader-next"),
    noteReaderPosition: document.getElementById("note-reader-position"),
    noteReaderCopy: document.getElementById("note-reader-copy"),
    noteReaderEdit: document.getElementById("note-reader-edit"),
    noteReaderClose: document.getElementById("note-reader-close"),
    noteReaderMeta: document.getElementById("note-reader-meta"),
    noteReaderTitle: document.getElementById("note-reader-title"),
    noteReaderText: document.getElementById("note-reader-text"),
    noteReaderTags: document.getElementById("note-reader-tags"),

    // Quick Note Dump Modal
    noteModalBackdrop: document.getElementById("note-modal-backdrop"),
    noteModalDialog: document.getElementById("note-modal-dialog"),
    noteModalHeading: document.getElementById("note-modal-heading"),
    noteModalClose: document.getElementById("note-modal-close"),
    noteTitleInput: document.getElementById("note-title-input"),
    noteTextInput: document.getElementById("note-text-input"),
    noteModalPeriods: document.getElementById("note-modal-periods"),
    noteModalCategories: document.getElementById("note-modal-categories"),
    noteNewCategoryInput: document.getElementById("note-new-category-input"),
    noteAddCategoryBtn: document.getElementById("note-add-category-btn"),
    noteModalError: document.getElementById("note-modal-error"),
    noteCancelBtn: document.getElementById("note-cancel-btn"),
    noteSaveBtn: document.getElementById("note-save-btn"),
  };
}
