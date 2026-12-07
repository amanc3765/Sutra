/**
 * Rendering for hero stats, period timeline strip, sub-period/theme filters,
 * and the active filter status bar.
 */

import { DEFAULT_ACCENT, el, safeAccent } from "./dom.js";
import {
  getAllSubPeriods,
  getAllThemes,
  getPeriodMeta,
  state,
} from "./state.js";

const SUBPERIOD_COLLAPSE_LIMIT = 10;

export function renderStats(els) {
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

export function renderPeriodFilters(els) {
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
      accent: DEFAULT_ACCENT,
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

export function renderSubPeriodFilters(els) {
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

  const hasOverflow = subPeriods.length > SUBPERIOD_COLLAPSE_LIMIT;
  els.toggleSubPeriodsBtn.hidden = !hasOverflow;
  els.toggleSubPeriodsBtn.textContent = state.subPeriodsExpanded
    ? "Show fewer"
    : `Show all (${subPeriods.length})`;
  els.toggleSubPeriodsBtn.setAttribute("aria-expanded", String(state.subPeriodsExpanded));
}

export function renderThemeFilters(els) {
  const themes = getAllThemes();
  const counts = new Map();
  for (const item of state.bytes) {
    if (item.theme) {
      counts.set(item.theme, (counts.get(item.theme) || 0) + 1);
    }
  }

  const allBtn = el(
    "button",
    `filter-pill${state.theme === "all" ? " is-active" : ""}`,
    "All Themes"
  );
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

export function renderActiveStatus(els, filteredCount) {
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
