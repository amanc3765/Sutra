/**
 * Application state, precomputed search index, filtering, and section grouping.
 */

export const state = {
  meta: null,
  bytes: [],
  period: "all",
  subPeriod: "all",
  theme: "all",
  query: "",
  activeByteId: null,
  subPeriodsExpanded: false,
};

let periodLookup = new Map();
let searchIndex = new Map();

export function initStore(payload) {
  state.meta = payload.meta || { periods: [], subPeriods: [], themes: [] };
  state.bytes = Array.isArray(payload.bytes) ? payload.bytes : [];

  periodLookup = new Map(
    (state.meta.periods || []).map((period) => [period.id, period])
  );

  searchIndex = new Map();
  for (const item of state.bytes) {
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
    searchIndex.set(item.id, haystack);
  }
}

export function getPeriodMeta(periodId) {
  return (
    periodLookup.get(periodId) || {
      id: periodId,
      label: periodId,
      span: "",
      accent: "#D49A52",
      summary: "",
      groupBySubPeriod: false,
    }
  );
}

export function getSubPeriodMeta(subPeriodName) {
  return state.meta?.subPeriodMeta?.[subPeriodName] || null;
}

export function getAllSubPeriods(periodFilter = "all") {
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

export function getAllThemes() {
  const configured = state.meta?.themes || [];
  const discovered = state.bytes.map((b) => b.theme).filter(Boolean);
  return [...new Set([...configured, ...discovered])];
}

export function getFilteredBytes() {
  const q = state.query.trim().toLowerCase();
  return state.bytes.filter((item) => {
    if (state.period !== "all" && item.period !== state.period) return false;
    if (state.subPeriod !== "all" && item.subPeriod !== state.subPeriod) return false;
    if (state.theme !== "all" && item.theme !== state.theme) return false;
    if (!q) return true;
    return (searchIndex.get(item.id) || "").includes(q);
  });
}

export function groupItemsByTheme(items) {
  const buckets = new Map();
  for (const item of items) {
    const key = item.theme || "Other";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }

  const configured = state.meta?.themes || [];
  const orderedKeys = [
    ...configured.filter((key) => buckets.has(key)),
    ...[...buckets.keys()].filter((key) => !configured.includes(key)),
  ];

  return orderedKeys.map((theme) => ({
    theme,
    items: buckets.get(theme),
  }));
}

function makeSection(kicker, title, span, accent, items) {
  const themeGroups = groupItemsByTheme(items);
  return {
    kicker,
    title,
    span,
    accent,
    themeGroups,
    items: themeGroups.flatMap((group) => group.items),
  };
}

function groupPeriodBySubPeriod(periodMeta, items) {
  const buckets = new Map();
  for (const item of items) {
    const key = item.subPeriod || "Other";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }

  const configured = state.meta?.subPeriods || [];
  const orderedKeys = [
    ...configured.filter((key) => buckets.has(key)),
    ...[...buckets.keys()].filter((key) => !configured.includes(key)),
  ];

  return orderedKeys.map((key) => {
    const info = getSubPeriodMeta(key);
    const kicker = info?.major ? `${periodMeta.label} \u00b7 Major Era` : periodMeta.label;
    return makeSection(kicker, key, info?.span || "", periodMeta.accent, buckets.get(key));
  });
}

/**
 * Returns grouped sections (each subdivided by theme sub-headings) when viewing
 * a period configured with `groupBySubPeriod: true` or all periods, or wraps
 * a single sub-period / non-subgrouped period so themes still appear underneath.
 */
export function buildGroupedSections(filtered) {
  if (state.period !== "all") {
    const periodMeta = getPeriodMeta(state.period);
    if (periodMeta.groupBySubPeriod) {
      return groupPeriodBySubPeriod(periodMeta, filtered);
    }
    return [
      makeSection("Period", periodMeta.label, periodMeta.span, periodMeta.accent, filtered),
    ];
  }

  if (state.subPeriod !== "all") {
    const first = filtered[0];
    const periodMeta = first ? getPeriodMeta(first.period) : getPeriodMeta("ancient");
    const info = getSubPeriodMeta(state.subPeriod);
    return [
      makeSection(
        periodMeta.label,
        state.subPeriod,
        info?.span || "",
        periodMeta.accent,
        filtered
      ),
    ];
  }

  const hasAnySubGrouped = (state.meta?.periods || []).some(
    (period) => period.groupBySubPeriod
  );
  if (!hasAnySubGrouped) {
    return null;
  }

  const sections = [];
  for (const period of state.meta.periods || []) {
    const pItems = filtered.filter((b) => b.period === period.id);
    if (pItems.length === 0) continue;

    if (period.groupBySubPeriod) {
      sections.push(...groupPeriodBySubPeriod(period, pItems));
    } else {
      sections.push(
        makeSection("Period", period.label, period.span, period.accent, pItems)
      );
    }
  }
  return sections;
}

/**
 * Returns visible bytes in the exact visual order displayed on screen,
 * keeping reader modal Next/Prev navigation aligned with grouped sections.
 */
export function getOrderedVisibleBytes() {
  const filtered = getFilteredBytes();
  const sections = buildGroupedSections(filtered);
  if (!sections) return filtered;
  return sections.flatMap((section) => section.items);
}

export function reconcileSubPeriod() {
  if (
    state.subPeriod !== "all" &&
    !getAllSubPeriods(state.period).includes(state.subPeriod)
  ) {
    state.subPeriod = "all";
  }
}

export function resetFilterState() {
  state.period = "all";
  state.subPeriod = "all";
  state.theme = "all";
  state.query = "";
}
