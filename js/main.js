/**
 * Sutra — Everyday India, Traced Back in Time
 * Application entry point: loads data/bytes.json, mounts initial views,
 * and binds delegated UI, keyboard, and hash-routing events.
 */

import { getElements } from "./dom.js";
import {
  renderPeriodFilters,
  renderStats,
  renderSubPeriodFilters,
  renderThemeFilters,
} from "./filters.js";
import { renderGrid, renderLoadError } from "./grid.js";
import {
  closeByte,
  copyShareLink,
  openByte,
  stepByte,
  syncFromHash,
} from "./reader.js";
import {
  getFilteredBytes,
  initStore,
  reconcileSubPeriod,
  resetFilterState,
  state,
} from "./state.js";

const els = getElements();

function renderAll() {
  renderPeriodFilters(els);
  renderSubPeriodFilters(els);
  renderThemeFilters(els);
  renderGrid(els);
}

function resetFilters() {
  resetFilterState();
  els.searchInput.value = "";
  renderAll();
}

function setPeriod(periodId) {
  state.period = periodId;
  reconcileSubPeriod();
  renderAll();
}

function bindEvents() {
  els.periodFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-period]");
    if (!btn) return;
    setPeriod(btn.dataset.period);
  });

  els.subPeriodFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-subperiod]");
    if (!btn) return;
    state.subPeriod = btn.dataset.subperiod;
    renderAll();
  });

  els.toggleSubPeriodsBtn.addEventListener("click", () => {
    state.subPeriodsExpanded = !state.subPeriodsExpanded;
    renderSubPeriodFilters(els);
  });

  els.themeFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-theme]");
    if (!btn) return;
    state.theme = btn.dataset.theme;
    renderAll();
  });

  els.searchInput.addEventListener("input", (e) => {
    state.query = e.target.value;
    renderGrid(els);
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
    openByte(els, choice.id);
  });

  // Card clicks & 3-pill pivots
  els.byteGrid.addEventListener("click", (e) => {
    const periodBtn = e.target.closest("[data-card-period]");
    if (periodBtn) {
      e.stopPropagation();
      setPeriod(periodBtn.dataset.cardPeriod);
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
      openByte(els, card.dataset.byteId);
    }
  });

  els.byteGrid.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest("[data-byte-id]");
    if (card && !e.target.closest("button")) {
      e.preventDefault();
      openByte(els, card.dataset.byteId);
    }
  });

  // Reader modal interactions
  els.readerClose.addEventListener("click", () => closeByte(els));
  els.readerBackdrop.addEventListener("click", (e) => {
    if (e.target === els.readerBackdrop) closeByte(els);
  });
  els.readerPrev.addEventListener("click", () => stepByte(els, -1));
  els.readerNext.addEventListener("click", () => stepByte(els, 1));
  els.readerCopyLink.addEventListener("click", () => copyShareLink(els));

  els.readerTags.addEventListener("click", (e) => {
    const periodBtn = e.target.closest("[data-jump-period]");
    const subBtn = e.target.closest("[data-jump-subperiod]");
    const themeBtn = e.target.closest("[data-jump-theme]");
    if (!periodBtn && !subBtn && !themeBtn) return;

    resetFilterState();
    els.searchInput.value = "";
    if (periodBtn) state.period = periodBtn.dataset.jumpPeriod;
    if (subBtn) state.subPeriod = subBtn.dataset.jumpSubperiod;
    if (themeBtn) state.theme = themeBtn.dataset.jumpTheme;
    closeByte(els);
    renderAll();
  });

  // Global keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (state.activeByteId) {
      if (e.key === "Escape") closeByte(els);
      if (e.key === "ArrowLeft") stepByte(els, -1);
      if (e.key === "ArrowRight") stepByte(els, 1);
      return;
    }

    if (e.key === "/" && document.activeElement !== els.searchInput) {
      e.preventDefault();
      els.searchInput.focus();
    }
  });

  window.addEventListener("hashchange", () => syncFromHash(els));
}

async function init() {
  try {
    const response = await fetch("data/bytes.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();

    initStore(payload);
    renderStats(els);
    renderAll();
    bindEvents();
    syncFromHash(els);
  } catch {
    renderLoadError(els);
  }
}

init();
