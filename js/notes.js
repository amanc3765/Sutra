/**
 * Notes workbench: raw copy-paste note dumping, custom categories,
 * period filtering, search, quick copy, edit, and delete.
 */

import { buildEraDot, DEFAULT_ACCENT, el, safeAccent } from "./dom.js";
import {
  createCategory,
  createNote,
  deleteCategory,
  deleteNote,
  getStorageMode,
  loadNotesData,
  updateNote,
} from "./notesApi.js";
import { getPeriodMeta, state } from "./state.js";

const UNASSIGNED_PERIOD = {
  id: "unassigned",
  label: "Unsorted",
  span: "No era yet",
  accent: "#847A6C",
  summary: "Raw notes waiting to be assigned to a historical period.",
};

export const notesState = {
  notes: [],
  categories: [],
  period: "all",
  category: "all",
  query: "",
  modalOpen: false,
  viewingId: null,
  editingId: null,
  draftPeriod: "unassigned",
  draftCategory: "Uncategorized",
  pendingDeleteId: null,
};

let lastFocusedElement = null;
let lastReaderFocusEl = null;
let readerCopyTimer = null;

const SVG_NS = "http://www.w3.org/2000/svg";

function createSvgIcon(drawFn) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.9");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  drawFn(svg);
  return svg;
}

function svgEl(tag, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs)) {
    node.setAttribute(key, String(val));
  }
  return node;
}

function buildEyeIcon() {
  return createSvgIcon((svg) => {
    svg.append(
      svgEl("path", { d: "M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" }),
      svgEl("circle", { cx: 12, cy: 12, r: 3 })
    );
  });
}

function buildCopyIcon() {
  return createSvgIcon((svg) => {
    svg.append(
      svgEl("rect", { x: 9, y: 9, width: 13, height: 13, rx: 2, ry: 2 }),
      svgEl("path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" })
    );
  });
}

function buildCheckIcon() {
  return createSvgIcon((svg) => {
    svg.append(svgEl("polyline", { points: "20 6 9 17 4 12" }));
  });
}

function buildEditIcon() {
  return createSvgIcon((svg) => {
    svg.append(
      svgEl("path", { d: "M12 20h9" }),
      svgEl("path", { d: "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" })
    );
  });
}

function buildTrashIcon() {
  return createSvgIcon((svg) => {
    svg.append(
      svgEl("polyline", { points: "3 6 5 6 21 6" }),
      svgEl("path", { d: "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" }),
      svgEl("path", { d: "M10 11v6" }),
      svgEl("path", { d: "M14 11v6" }),
      svgEl("path", { d: "M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" })
    );
  });
}

function getNotePeriodMeta(periodId) {
  if (!periodId || periodId === "unassigned") return UNASSIGNED_PERIOD;
  return getPeriodMeta(periodId);
}

function formatNoteDate(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getAllCategories() {
  const configured = notesState.categories || [];
  const fromNotes = notesState.notes
    .map((n) => n.category)
    .filter((c) => c && c !== "Uncategorized");
  return [...new Set([...configured, ...fromNotes])];
}

function getFilteredNotes() {
  const q = notesState.query.trim().toLowerCase();
  return notesState.notes.filter((note) => {
    const notePeriod = note.period || "unassigned";
    const noteCat = note.category || "Uncategorized";
    if (notesState.period !== "all" && notePeriod !== notesState.period) return false;
    if (notesState.category !== "all" && noteCat !== notesState.category) return false;
    if (!q) return true;
    const periodLabel = getNotePeriodMeta(notePeriod).label;
    const haystack = [note.title, note.text, noteCat, periodLabel]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

function syncNotesCountBadge(els) {
  els.tabNotesCount.textContent = String(notesState.notes.length);
}

function renderNotesStats(els) {
  const periodSet = new Set(
    notesState.notes.map((n) => n.period).filter((p) => p && p !== "unassigned")
  );
  const stats = [
    { value: notesState.notes.length, label: "Notes" },
    { value: getAllCategories().length, label: "Categories" },
    { value: periodSet.size, label: "Periods" },
  ];

  const nodes = stats.map(({ value, label }) => {
    const wrap = el("div", "stat-item");
    wrap.append(el("span", "stat-value", value), el("span", "stat-label", label));
    return wrap;
  });
  els.notesStats.replaceChildren(...nodes);

  const mode = getStorageMode();
  els.notesStorageBadge.textContent =
    mode === "file"
      ? "Saved locally to data/notes.json"
      : "Saved in browser localStorage (run python3 server.py to persist to disk)";
}

function buildPeriodButton({ id, label, count, span, accent, active }) {
  const btn = el("button", `period-btn${active ? " is-active" : ""}`);
  btn.type = "button";
  btn.dataset.notePeriod = id;
  btn.style.setProperty("--period-accent", safeAccent(accent));

  const top = el("span", "period-top");
  top.append(el("span", "period-name", label), el("span", "period-count", count));
  btn.append(top, el("span", "period-span", span));
  return btn;
}

function renderNotesPeriodFilters(els) {
  const counts = new Map();
  for (const note of notesState.notes) {
    const pid = note.period || "unassigned";
    counts.set(pid, (counts.get(pid) || 0) + 1);
  }

  const periods = state.meta?.periods || [];
  const buttons = [
    buildPeriodButton({
      id: "all",
      label: "All Periods",
      count: notesState.notes.length,
      span: "All eras & unsorted",
      accent: DEFAULT_ACCENT,
      active: notesState.period === "all",
    }),
    ...periods.map((period) =>
      buildPeriodButton({
        id: period.id,
        label: period.label,
        count: counts.get(period.id) || 0,
        span: period.span,
        accent: period.accent,
        active: notesState.period === period.id,
      })
    ),
  ];

  if ((counts.get("unassigned") || 0) > 0 || notesState.period === "unassigned") {
    buttons.push(
      buildPeriodButton({
        id: "unassigned",
        label: UNASSIGNED_PERIOD.label,
        count: counts.get("unassigned") || 0,
        span: UNASSIGNED_PERIOD.span,
        accent: UNASSIGNED_PERIOD.accent,
        active: notesState.period === "unassigned",
      })
    );
  }

  els.notesPeriodFilters.replaceChildren(...buttons);

  if (notesState.period === "all") {
    els.notesPeriodSummary.textContent = "Filter unprocessed notes by historical era";
  } else {
    const active = getNotePeriodMeta(notesState.period);
    els.notesPeriodSummary.textContent = active.summary || active.span;
  }
}

function renderNotesCategoryFilters(els) {
  const counts = new Map();
  for (const note of notesState.notes) {
    const cat = note.category || "Uncategorized";
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }

  const allBtn = el(
    "button",
    `filter-pill${notesState.category === "all" ? " is-active" : ""}`,
    "All Categories"
  );
  allBtn.type = "button";
  allBtn.dataset.noteCategory = "all";

  const nodes = [allBtn];

  for (const cat of getAllCategories()) {
    const wrap = el("span", `category-pill-wrap${notesState.category === cat ? " is-active" : ""}`);
    const selectBtn = el("button", "category-pill-select");
    selectBtn.type = "button";
    selectBtn.dataset.noteCategory = cat;
    selectBtn.append(el("span", "", cat), el("span", "filter-pill-count", counts.get(cat) || 0));

    const removeBtn = el("button", "category-pill-remove", "\u00d7");
    removeBtn.type = "button";
    removeBtn.dataset.removeCategory = cat;
    removeBtn.title = `Remove category "${cat}" (notes move to Uncategorized)`;
    removeBtn.setAttribute("aria-label", `Remove category ${cat}`);

    wrap.append(selectBtn, removeBtn);
    nodes.push(wrap);
  }

  if ((counts.get("Uncategorized") || 0) > 0 || notesState.category === "Uncategorized") {
    const uncatBtn = el(
      "button",
      `filter-pill${notesState.category === "Uncategorized" ? " is-active" : ""}`
    );
    uncatBtn.type = "button";
    uncatBtn.dataset.noteCategory = "Uncategorized";
    uncatBtn.append(
      el("span", "", "Uncategorized"),
      el("span", "filter-pill-count", counts.get("Uncategorized") || 0)
    );
    nodes.push(uncatBtn);
  }

  els.notesCategoryFilters.replaceChildren(...nodes);
}

function renderNotesStatus(els, filteredCount) {
  const total = notesState.notes.length;
  if (total === 0) {
    els.notesResultsCount.textContent = "No notes dumped yet";
  } else {
    els.notesResultsCount.textContent =
      filteredCount === total
        ? `Showing all ${total} ${total === 1 ? "note" : "notes"}`
        : `Showing ${filteredCount} of ${total} notes`;
  }

  const chips = [];
  if (notesState.period !== "all") {
    chips.push({ kind: "period", label: `Period: ${getNotePeriodMeta(notesState.period).label}` });
  }
  if (notesState.category !== "all") {
    chips.push({ kind: "category", label: `Category: ${notesState.category}` });
  }
  if (notesState.query.trim()) {
    chips.push({ kind: "query", label: `Search: "${notesState.query.trim()}"` });
  }

  const chipNodes = chips.map((chip) => {
    const span = el("span", "active-chip");
    const removeBtn = el("button", "", "\u00d7");
    removeBtn.type = "button";
    removeBtn.dataset.removeNoteFilter = chip.kind;
    removeBtn.setAttribute("aria-label", `Remove ${chip.label}`);
    span.append(el("span", "", chip.label), removeBtn);
    return span;
  });

  els.notesActiveChips.replaceChildren(...chipNodes);
  els.notesClearFiltersBtn.hidden = chips.length === 0;
}

function buildNoteCard(note) {
  const periodMeta = getNotePeriodMeta(note.period);
  const category = note.category || "Uncategorized";
  const accent = safeAccent(periodMeta.accent);
  const isConfirmingDelete = notesState.pendingDeleteId === note.id;

  const card = el("article", "note-card");
  card.dataset.noteId = note.id;
  card.style.setProperty("--era-color", accent);

  const header = el("div", "note-card-header");
  const headLeft = el("div", "note-card-head-left");

  if (note.title) {
    const titleEl = el("h2", "card-hook note-card-title", note.title);
    titleEl.dataset.viewNote = note.id;
    titleEl.title = "Read note in focus mode";
    headLeft.append(titleEl);
  }

  const pillsWrap = el("div", "note-card-pills");

  const periodPill = el("button", "tag-mini tag-mini--period");
  periodPill.type = "button";
  periodPill.style.setProperty("--era-color", accent);
  periodPill.dataset.cardNotePeriod = note.period || "unassigned";
  periodPill.append(buildEraDot(), el("span", "", periodMeta.label));

  const catPill = el("button", "tag-mini tag-mini--theme", category);
  catPill.type = "button";
  catPill.dataset.cardNoteCategory = category;

  const dateLabel = formatNoteDate(note.updatedAt || note.createdAt);
  const wordCount = note.text.trim().split(/\s+/).filter(Boolean).length;
  const metaText = [dateLabel, `${wordCount}w`].filter(Boolean).join(" \u00b7 ");

  pillsWrap.append(periodPill, catPill, el("span", "note-word-count", metaText));
  headLeft.append(pillsWrap);

  const actions = el("div", "note-card-actions");

  const viewBtn = el("button", "note-icon-btn note-icon-btn--eye");
  viewBtn.type = "button";
  viewBtn.dataset.viewNote = note.id;
  viewBtn.title = "Read note in focus mode";
  viewBtn.setAttribute("aria-label", "Read note in focus mode");
  viewBtn.append(buildEyeIcon());

  const copyBtn = el("button", "note-icon-btn");
  copyBtn.type = "button";
  copyBtn.dataset.copyNote = note.id;
  copyBtn.title = "Copy note text";
  copyBtn.setAttribute("aria-label", "Copy note text");
  copyBtn.append(buildCopyIcon());

  const editBtn = el("button", "note-icon-btn");
  editBtn.type = "button";
  editBtn.dataset.editNote = note.id;
  editBtn.title = "Edit note";
  editBtn.setAttribute("aria-label", "Edit note");
  editBtn.append(buildEditIcon());

  const deleteBtn = el(
    "button",
    `note-icon-btn note-icon-btn--danger${isConfirmingDelete ? " is-confirming" : ""}`
  );
  deleteBtn.type = "button";
  deleteBtn.dataset.deleteNote = note.id;
  deleteBtn.title = isConfirmingDelete ? "Click again to permanently delete" : "Delete note";
  deleteBtn.setAttribute(
    "aria-label",
    isConfirmingDelete ? "Confirm delete note" : "Delete note"
  );
  deleteBtn.append(isConfirmingDelete ? buildCheckIcon() : buildTrashIcon());

  actions.append(viewBtn, copyBtn, editBtn, deleteBtn);
  header.append(headLeft, actions);

  const textWrap = el("div", "note-card-clip");
  textWrap.dataset.viewNote = note.id;
  textWrap.title = "Click to read full note in focus mode";
  textWrap.append(el("p", "note-card-text", note.text));

  card.append(header, textWrap);
  return card;
}

export function renderNotesGrid(els) {
  const filtered = getFilteredNotes();
  renderNotesStatus(els, filtered.length);

  if (notesState.notes.length === 0) {
    els.notesGrid.replaceChildren();
    els.notesEmptyState.hidden = false;
    els.notesEmptyTitle.textContent = "Your raw notes inbox is empty";
    els.notesEmptyDesc.textContent =
      "Click + Add Note to dump quotes, book excerpts, or rough ideas—then tag them by period and category to turn into Sutra bytes later.";
    els.notesEmptyActionBtn.textContent = "+ Add your first note";
    els.notesEmptyActionBtn.dataset.emptyAction = "add";
    return;
  }

  if (filtered.length === 0) {
    els.notesGrid.replaceChildren();
    els.notesEmptyState.hidden = false;
    els.notesEmptyTitle.textContent = "No matching notes";
    els.notesEmptyDesc.textContent =
      "Try clearing your period, category, or search filter.";
    els.notesEmptyActionBtn.textContent = "Show all notes";
    els.notesEmptyActionBtn.dataset.emptyAction = "reset";
    return;
  }

  els.notesEmptyState.hidden = true;
  els.notesGrid.replaceChildren(...filtered.map(buildNoteCard));
}

export function renderAllNotes(els) {
  syncNotesCountBadge(els);
  renderNotesStats(els);
  renderNotesPeriodFilters(els);
  renderNotesCategoryFilters(els);
  renderNotesGrid(els);
}

/* --------------------------------------------------------------------------
   Note Focus Reader Modal
   -------------------------------------------------------------------------- */
function getNoteNavList() {
  const filtered = getFilteredNotes();
  if (filtered.some((n) => n.id === notesState.viewingId)) {
    return filtered;
  }
  return notesState.notes;
}

export function openNoteReader(els, noteId) {
  const note = notesState.notes.find((n) => n.id === noteId);
  if (!note) return;

  if (!notesState.viewingId && document.activeElement instanceof HTMLElement) {
    lastReaderFocusEl = document.activeElement;
  }

  notesState.viewingId = note.id;
  notesState.pendingDeleteId = null;

  const periodMeta = getNotePeriodMeta(note.period);
  const category = note.category || "Uncategorized";
  const accent = safeAccent(periodMeta.accent);
  const navList = getNoteNavList();
  const idx = navList.findIndex((n) => n.id === note.id);

  els.noteReaderDialog.style.setProperty("--era-color", accent);
  els.noteReaderPosition.textContent = `${idx + 1} / ${navList.length}`;
  els.noteReaderPrev.disabled = navList.length <= 1;
  els.noteReaderNext.disabled = navList.length <= 1;

  const dateLabel = formatNoteDate(note.updatedAt || note.createdAt);
  const wordCount = note.text.trim().split(/\s+/).filter(Boolean).length;
  els.noteReaderMeta.textContent = [dateLabel, `${wordCount} ${wordCount === 1 ? "word" : "words"}`]
    .filter(Boolean)
    .join(" \u00b7 ");

  els.noteReaderTitle.textContent = note.title || "Raw Note";
  els.noteReaderText.textContent = note.text;

  const periodPill = el("button", "filter-pill filter-pill--period");
  periodPill.type = "button";
  periodPill.style.setProperty("--era-color", accent);
  periodPill.dataset.readerNotePeriod = note.period || "unassigned";
  periodPill.append(buildEraDot(), el("span", "", periodMeta.label));

  const catPill = el("button", "filter-pill filter-pill--theme", category);
  catPill.type = "button";
  catPill.dataset.readerNoteCategory = category;

  els.noteReaderTags.replaceChildren(periodPill, catPill);

  els.noteReaderBackdrop.hidden = false;
  document.body.classList.add("modal-open");
  els.noteReaderScroll.scrollTop = 0;
  els.noteReaderDialog.focus();
}

export function closeNoteReader(els) {
  if (!notesState.viewingId) return;
  notesState.viewingId = null;
  els.noteReaderBackdrop.hidden = true;
  if (!notesState.modalOpen) {
    document.body.classList.remove("modal-open");
  }
  if (lastReaderFocusEl && lastReaderFocusEl.isConnected) {
    lastReaderFocusEl.focus();
  }
  lastReaderFocusEl = null;
}

export function stepNoteReader(els, delta) {
  if (!notesState.viewingId) return;
  const navList = getNoteNavList();
  if (navList.length <= 1) return;
  const currentIdx = navList.findIndex((n) => n.id === notesState.viewingId);
  const nextIdx = (currentIdx + delta + navList.length) % navList.length;
  openNoteReader(els, navList[nextIdx].id);
}

/* --------------------------------------------------------------------------
   Add / Edit Note Dump Modal
   -------------------------------------------------------------------------- */
function renderModalPeriodPicker(els) {
  const periods = [...(state.meta?.periods || []), UNASSIGNED_PERIOD];
  const buttons = periods.map((period) => {
    const active = notesState.draftPeriod === period.id;
    const btn = el("button", `modal-choice-pill${active ? " is-active" : ""}`);
    btn.type = "button";
    btn.dataset.draftPeriod = period.id;
    btn.style.setProperty("--era-color", safeAccent(period.accent));
    btn.append(buildEraDot(), el("span", "", period.label));
    return btn;
  });
  els.noteModalPeriods.replaceChildren(...buttons);
}

function renderModalCategoryPicker(els) {
  const options = ["Uncategorized", ...getAllCategories()];
  const buttons = options.map((cat) => {
    const active = notesState.draftCategory === cat;
    const btn = el("button", `modal-choice-pill${active ? " is-active" : ""}`, cat);
    btn.type = "button";
    btn.dataset.draftCategory = cat;
    return btn;
  });
  els.noteModalCategories.replaceChildren(...buttons);
}

function setModalError(els, message) {
  els.noteModalError.textContent = message || "";
  els.noteModalError.hidden = !message;
}

export function openNoteModal(els, noteId = null) {
  if (!notesState.modalOpen && document.activeElement instanceof HTMLElement) {
    lastFocusedElement = document.activeElement;
  }

  const existing = noteId ? notesState.notes.find((n) => n.id === noteId) : null;
  notesState.editingId = existing ? existing.id : null;
  notesState.modalOpen = true;
  notesState.pendingDeleteId = null;

  if (existing) {
    els.noteModalHeading.textContent = "Edit Note";
    els.noteSaveBtn.textContent = "Save changes";
    els.noteTitleInput.value = existing.title || "";
    els.noteTextInput.value = existing.text || "";
    notesState.draftPeriod = existing.period || "unassigned";
    notesState.draftCategory = existing.category || "Uncategorized";
  } else {
    els.noteModalHeading.textContent = "Dump a Note";
    els.noteSaveBtn.textContent = "Save note";
    els.noteTitleInput.value = "";
    els.noteTextInput.value = "";
    notesState.draftPeriod =
      notesState.period !== "all" ? notesState.period : "unassigned";
    notesState.draftCategory =
      notesState.category !== "all" ? notesState.category : "Uncategorized";
  }

  els.noteNewCategoryInput.value = "";
  setModalError(els, "");
  renderModalPeriodPicker(els);
  renderModalCategoryPicker(els);

  els.noteModalBackdrop.hidden = false;
  document.body.classList.add("modal-open");
  els.noteTextInput.focus();
}

export function closeNoteModal(els) {
  if (!notesState.modalOpen) return;
  notesState.modalOpen = false;
  notesState.editingId = null;
  els.noteModalBackdrop.hidden = true;
  document.body.classList.remove("modal-open");

  if (lastFocusedElement && lastFocusedElement.isConnected) {
    lastFocusedElement.focus();
  }
  lastFocusedElement = null;
}

async function handleSaveNote(els, onSaved) {
  const text = els.noteTextInput.value.trim();
  if (!text) {
    setModalError(els, "Paste or type some text before saving.");
    els.noteTextInput.focus();
    return;
  }

  const inlineNewCat = els.noteNewCategoryInput.value.trim();
  const category = inlineNewCat || notesState.draftCategory || "Uncategorized";
  const draft = {
    title: els.noteTitleInput.value.trim(),
    text,
    period: notesState.draftPeriod || "unassigned",
    category,
  };

  els.noteSaveBtn.disabled = true;
  setModalError(els, "");

  try {
    if (notesState.editingId) {
      const result = await updateNote(notesState.editingId, draft);
      const idx = notesState.notes.findIndex((n) => n.id === notesState.editingId);
      if (idx !== -1) notesState.notes[idx] = result.note;
      notesState.categories = result.categories;
    } else {
      const result = await createNote(draft);
      notesState.notes.unshift(result.note);
      notesState.categories = result.categories;
    }
    closeNoteModal(els);
    renderAllNotes(els);
    if (onSaved) onSaved();
  } catch (err) {
    setModalError(els, err instanceof Error ? err.message : "Could not save note.");
  } finally {
    els.noteSaveBtn.disabled = false;
  }
}

async function handleCreateCategory(els, inputEl, selectInModal = false) {
  const raw = inputEl.value.trim();
  if (!raw) return;

  try {
    const result = await createCategory(raw);
    notesState.categories = result.categories;
    inputEl.value = "";
    if (selectInModal) {
      notesState.draftCategory = result.category;
      renderModalCategoryPicker(els);
      setModalError(els, "");
    }
    renderAllNotes(els);
  } catch (err) {
    if (selectInModal) {
      setModalError(els, err instanceof Error ? err.message : "Could not create category.");
    }
  }
}

export function resetNotesFilters(els, searchInput) {
  notesState.period = "all";
  notesState.category = "all";
  notesState.query = "";
  notesState.pendingDeleteId = null;
  if (searchInput) searchInput.value = "";
  renderAllNotes(els);
}

export async function initNotes(els) {
  const data = await loadNotesData();
  notesState.categories = data.categories || [];
  notesState.notes = data.notes || [];
  renderAllNotes(els);
}

export function bindNotesEvents(els, { onNoteSaved }) {
  els.notesPeriodFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-note-period]");
    if (!btn) return;
    notesState.period = btn.dataset.notePeriod;
    notesState.pendingDeleteId = null;
    renderAllNotes(els);
  });

  els.notesCategoryFilters.addEventListener("click", async (e) => {
    const removeBtn = e.target.closest("[data-remove-category]");
    if (removeBtn) {
      e.stopPropagation();
      const cat = removeBtn.dataset.removeCategory;
      try {
        const result = await deleteCategory(cat);
        notesState.categories = result.categories;
        for (const note of notesState.notes) {
          if (String(note.category || "").toLowerCase() === cat.toLowerCase()) {
            note.category = "Uncategorized";
          }
        }
        if (notesState.category.toLowerCase() === cat.toLowerCase()) {
          notesState.category = "all";
        }
        renderAllNotes(els);
      } catch {
        // Keep UI unchanged on failure
      }
      return;
    }

    const catBtn = e.target.closest("[data-note-category]");
    if (!catBtn) return;
    notesState.category = catBtn.dataset.noteCategory;
    notesState.pendingDeleteId = null;
    renderAllNotes(els);
  });

  els.notesAddCategoryBtn.addEventListener("click", () => {
    handleCreateCategory(els, els.notesNewCategoryInput, false);
  });

  els.notesNewCategoryInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleCreateCategory(els, els.notesNewCategoryInput, false);
    }
  });

  els.notesActiveChips.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-note-filter]");
    if (!btn) return;
    const kind = btn.dataset.removeNoteFilter;
    if (kind === "period") notesState.period = "all";
    if (kind === "category") notesState.category = "all";
    if (kind === "query") {
      notesState.query = "";
      els.searchInput.value = "";
    }
    renderAllNotes(els);
  });

  els.notesClearFiltersBtn.addEventListener("click", () => {
    resetNotesFilters(els, els.searchInput);
  });

  els.notesEmptyActionBtn.addEventListener("click", () => {
    if (els.notesEmptyActionBtn.dataset.emptyAction === "add") {
      openNoteModal(els);
    } else {
      resetNotesFilters(els, els.searchInput);
    }
  });

  els.notesHeroAddBtn.addEventListener("click", () => openNoteModal(els));

  // Notes grid actions: copy, edit, delete, pill pivot
  els.notesGrid.addEventListener("click", async (e) => {
    const copyBtn = e.target.closest("[data-copy-note]");
    if (copyBtn) {
      const note = notesState.notes.find((n) => n.id === copyBtn.dataset.copyNote);
      if (!note) return;
      try {
        await navigator.clipboard.writeText(note.text);
        copyBtn.replaceChildren(buildCheckIcon());
        copyBtn.classList.add("is-copied");
        copyBtn.title = "Copied!";
      } catch {
        copyBtn.title = "Copy failed";
      }
      window.setTimeout(() => {
        if (copyBtn.isConnected) {
          copyBtn.replaceChildren(buildCopyIcon());
          copyBtn.classList.remove("is-copied");
          copyBtn.title = "Copy note text";
        }
      }, 1500);
      return;
    }

    const deleteBtn = e.target.closest("[data-delete-note]");
    if (deleteBtn) {
      const id = deleteBtn.dataset.deleteNote;
      if (notesState.pendingDeleteId !== id) {
        notesState.pendingDeleteId = id;
        renderNotesGrid(els);
        return;
      }
      try {
        await deleteNote(id);
        notesState.notes = notesState.notes.filter((n) => n.id !== id);
        notesState.pendingDeleteId = null;
        renderAllNotes(els);
      } catch {
        notesState.pendingDeleteId = null;
        renderNotesGrid(els);
      }
      return;
    }

    const periodPill = e.target.closest("[data-card-note-period]");
    if (periodPill) {
      notesState.period = periodPill.dataset.cardNotePeriod;
      notesState.pendingDeleteId = null;
      renderAllNotes(els);
      return;
    }

    const catPill = e.target.closest("[data-card-note-category]");
    if (catPill) {
      notesState.category = catPill.dataset.cardNoteCategory;
      notesState.pendingDeleteId = null;
      renderAllNotes(els);
      return;
    }

    const viewTrigger = e.target.closest("[data-view-note]");
    if (viewTrigger) {
      openNoteReader(els, viewTrigger.dataset.viewNote);
      return;
    }

    const editTrigger = e.target.closest("[data-edit-note]");
    if (editTrigger) {
      openNoteModal(els, editTrigger.dataset.editNote);
    }
  });

  // Note Focus Reader modal controls
  els.noteReaderClose.addEventListener("click", () => closeNoteReader(els));
  els.noteReaderBackdrop.addEventListener("click", (e) => {
    if (e.target === els.noteReaderBackdrop) closeNoteReader(els);
  });
  els.noteReaderPrev.addEventListener("click", () => stepNoteReader(els, -1));
  els.noteReaderNext.addEventListener("click", () => stepNoteReader(els, 1));

  els.noteReaderCopy.addEventListener("click", async () => {
    const note = notesState.notes.find((n) => n.id === notesState.viewingId);
    if (!note) return;
    try {
      await navigator.clipboard.writeText(note.text);
      els.noteReaderCopy.replaceChildren(buildCheckIcon());
      els.noteReaderCopy.classList.add("is-copied");
      els.noteReaderCopy.title = "Copied!";
    } catch {
      els.noteReaderCopy.title = "Copy failed";
    }
    if (readerCopyTimer !== null) window.clearTimeout(readerCopyTimer);
    readerCopyTimer = window.setTimeout(() => {
      els.noteReaderCopy.replaceChildren(buildCopyIcon());
      els.noteReaderCopy.classList.remove("is-copied");
      els.noteReaderCopy.title = "Copy note text";
      readerCopyTimer = null;
    }, 1500);
  });

  els.noteReaderEdit.addEventListener("click", () => {
    const id = notesState.viewingId;
    if (!id) return;
    closeNoteReader(els);
    openNoteModal(els, id);
  });

  els.noteReaderTags.addEventListener("click", (e) => {
    const periodBtn = e.target.closest("[data-reader-note-period]");
    const catBtn = e.target.closest("[data-reader-note-category]");
    if (!periodBtn && !catBtn) return;

    notesState.period = periodBtn ? periodBtn.dataset.readerNotePeriod : "all";
    notesState.category = catBtn ? catBtn.dataset.readerNoteCategory : "all";
    closeNoteReader(els);
    renderAllNotes(els);
  });

  // Note dump modal controls
  els.noteModalClose.addEventListener("click", () => closeNoteModal(els));
  els.noteCancelBtn.addEventListener("click", () => closeNoteModal(els));
  els.noteModalBackdrop.addEventListener("click", (e) => {
    if (e.target === els.noteModalBackdrop) closeNoteModal(els);
  });

  els.noteModalPeriods.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-draft-period]");
    if (!btn) return;
    notesState.draftPeriod = btn.dataset.draftPeriod;
    renderModalPeriodPicker(els);
  });

  els.noteModalCategories.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-draft-category]");
    if (!btn) return;
    notesState.draftCategory = btn.dataset.draftCategory;
    els.noteNewCategoryInput.value = "";
    renderModalCategoryPicker(els);
  });

  els.noteAddCategoryBtn.addEventListener("click", () => {
    handleCreateCategory(els, els.noteNewCategoryInput, true);
  });

  els.noteNewCategoryInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleCreateCategory(els, els.noteNewCategoryInput, true);
    }
  });

  els.noteSaveBtn.addEventListener("click", () => handleSaveNote(els, onNoteSaved));

  els.noteModalDialog.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      handleSaveNote(els, onNoteSaved);
    }
  });
}
