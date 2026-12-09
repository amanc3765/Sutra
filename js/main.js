/**
 * Sutra — Everyday India, Traced Back in Time
 * Application entry point: loads data/bytes.json + local notes,
 * coordinates Bytes / Notes tabs, delegated events, keyboard shortcuts, and hash routing.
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
  bindNotesEvents,
  closeNoteModal,
  closeNoteReader,
  initNotes,
  notesState,
  openNoteModal,
  renderAllNotes,
  renderNotesGrid,
  resetNotesFilters,
  stepNoteReader,
} from "./notes.js";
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
let activeTab = "bytes"; // "bytes" | "notes"

function renderAllBytes() {
  renderPeriodFilters(els);
  renderSubPeriodFilters(els);
  renderThemeFilters(els);
  renderGrid(els);
}

function resetBytesFilters() {
  resetFilterState();
  els.searchInput.value = "";
  renderAllBytes();
}

function setPeriod(periodId) {
  state.period = periodId;
  reconcileSubPeriod();
  renderAllBytes();
}

function setActiveTab(tab, updateHash = true) {
  activeTab = tab === "notes" ? "notes" : "bytes";
  const isNotes = activeTab === "notes";

  els.bytesView.hidden = isNotes;
  els.notesView.hidden = !isNotes;
  els.randomByteBtn.hidden = isNotes;

  els.tabBytesBtn.classList.toggle("is-active", !isNotes);
  els.tabBytesBtn.setAttribute("aria-selected", String(!isNotes));
  els.tabNotesBtn.classList.toggle("is-active", isNotes);
  els.tabNotesBtn.setAttribute("aria-selected", String(isNotes));

  els.searchInput.value = isNotes ? notesState.query : state.query;
  els.searchInput.placeholder = isNotes
    ? "Search raw notes, categories, periods..."
    : "Search questions, periods, themes...";
  els.searchInput.setAttribute(
    "aria-label",
    isNotes ? "Search raw notes" : "Search history bytes"
  );

  if (isNotes) {
    closeByte(els, false);
    renderAllNotes(els);
    if (updateHash && window.location.hash !== "#notes") {
      history.pushState(null, "", "#notes");
    }
  } else {
    closeNoteReader(els);
    if (updateHash && window.location.hash === "#notes") {
      history.pushState(null, "", window.location.pathname + window.location.search);
    }
  }
}

function handleHashSync() {
  if (window.location.hash === "#notes") {
    setActiveTab("notes", false);
    return;
  }
  if (activeTab === "notes") {
    setActiveTab("bytes", false);
  }
  syncFromHash(els);
}

function bindEvents() {
  // Top navigation tabs & quick dump button
  els.tabBytesBtn.addEventListener("click", () => setActiveTab("bytes"));
  els.tabNotesBtn.addEventListener("click", () => setActiveTab("notes"));
  els.addNoteHeaderBtn.addEventListener("click", () => openNoteModal(els));

  // Bytes filters
  els.periodFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-period]");
    if (!btn) return;
    setPeriod(btn.dataset.period);
  });

  els.subPeriodFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-subperiod]");
    if (!btn) return;
    state.subPeriod = btn.dataset.subperiod;
    renderAllBytes();
  });

  els.toggleSubPeriodsBtn.addEventListener("click", () => {
    state.subPeriodsExpanded = !state.subPeriodsExpanded;
    renderSubPeriodFilters(els);
  });

  els.themeFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-theme]");
    if (!btn) return;
    state.theme = btn.dataset.theme;
    renderAllBytes();
  });

  // Shared header search routes to active tab
  els.searchInput.addEventListener("input", (e) => {
    const val = e.target.value;
    if (activeTab === "notes") {
      notesState.query = val;
      renderNotesGrid(els);
    } else {
      state.query = val;
      renderGrid(els);
    }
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
    renderAllBytes();
  });

  els.clearFiltersBtn.addEventListener("click", resetBytesFilters);
  els.emptyResetBtn.addEventListener("click", resetBytesFilters);
  els.brandReset.addEventListener("click", (e) => {
    e.preventDefault();
    if (activeTab === "notes") {
      resetNotesFilters(els, els.searchInput);
    } else {
      resetBytesFilters();
    }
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
      renderAllBytes();
      return;
    }
    const themeBtn = e.target.closest("[data-card-theme]");
    if (themeBtn) {
      e.stopPropagation();
      state.theme = themeBtn.dataset.cardTheme;
      renderAllBytes();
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
    renderAllBytes();
  });

  // Notes tab & quick dump modal events
  bindNotesEvents(els, {
    onNoteSaved: () => {
      if (activeTab === "notes") {
        renderAllNotes(els);
      }
    },
  });

  // Global keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (notesState.modalOpen) {
      if (e.key === "Escape") closeNoteModal(els);
      return;
    }

    if (notesState.viewingId) {
      if (e.key === "Escape") closeNoteReader(els);
      if (e.key === "ArrowLeft") stepNoteReader(els, -1);
      if (e.key === "ArrowRight") stepNoteReader(els, 1);
      return;
    }

    if (state.activeByteId) {
      if (e.key === "Escape") closeByte(els);
      if (e.key === "ArrowLeft") stepByte(els, -1);
      if (e.key === "ArrowRight") stepByte(els, 1);
      return;
    }

    const activeEl = document.activeElement;
    const isTyping =
      activeEl instanceof HTMLInputElement ||
      activeEl instanceof HTMLTextAreaElement ||
      (activeEl instanceof HTMLElement && activeEl.isContentEditable);

    if (e.key === "/" && !isTyping) {
      e.preventDefault();
      els.searchInput.focus();
    }
  });

  window.addEventListener("hashchange", handleHashSync);
}

async function init() {
  try {
    const response = await fetch("data/bytes.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();

    initStore(payload);
    renderStats(els);
    renderAllBytes();
    await initNotes(els);
    bindEvents();
    handleHashSync();
  } catch {
    renderLoadError(els);
  }
}

init();
