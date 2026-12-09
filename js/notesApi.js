/**
 * Persistence adapter for Sutra raw Notes & custom Categories.
 * Uses the local Python server API (/api/notes -> data/notes.json) when available,
 * and falls back gracefully to browser localStorage on static-only hosts.
 */

const STORAGE_KEY = "sutra_notes_v1";
const API_HEADERS = {
  "Content-Type": "application/json",
  "X-Sutra-Client": "local",
};

let storageMode = "file"; // "file" | "browser"

export function getStorageMode() {
  return storageMode;
}

function normalizeCategory(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/\s+/g, " ");
}

function loadLocalStore() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { categories: [], notes: [] };
    const parsed = JSON.parse(raw);
    return {
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
    };
  } catch {
    return { categories: [], notes: [] };
  }
}

function saveLocalStore(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    throw new Error("Browser storage is full or unavailable.");
  }
}

function ensureLocalCategory(categories, name) {
  const cleaned = normalizeCategory(name);
  if (!cleaned || cleaned.toLowerCase() === "uncategorized") {
    return "Uncategorized";
  }
  const existing = categories.find((c) => c.toLowerCase() === cleaned.toLowerCase());
  if (existing) return existing;
  categories.push(cleaned);
  return cleaned;
}

async function parseError(response, fallback) {
  try {
    const payload = await response.json();
    if (payload && typeof payload.error === "string") return payload.error;
  } catch {
    // ignore non-JSON error bodies
  }
  return fallback;
}

export async function loadNotesData() {
  try {
    const response = await fetch("/api/notes", { cache: "no-store" });
    const contentType = response.headers.get("content-type") || "";
    if (response.ok && contentType.includes("application/json")) {
      const payload = await response.json();
      if (Array.isArray(payload.notes) && Array.isArray(payload.categories)) {
        storageMode = "file";
        return payload;
      }
    }
  } catch {
    // Fallback to browser storage below
  }

  storageMode = "browser";
  return loadLocalStore();
}

export async function createNote(draft) {
  if (storageMode === "file") {
    const response = await fetch("/api/notes", {
      method: "POST",
      headers: API_HEADERS,
      body: JSON.stringify(draft),
    });
    if (!response.ok) {
      throw new Error(await parseError(response, "Could not save note."));
    }
    return response.json();
  }

  const store = loadLocalStore();
  const text = String(draft.text || "").trim();
  if (!text) throw new Error("Note text is required.");
  const category = ensureLocalCategory(store.categories, draft.category || "");
  const now = new Date().toISOString();
  const rand = Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0");
  const note = {
    id: `note-${Date.now()}-${rand}`,
    title: normalizeCategory(draft.title || ""),
    text,
    period: draft.period || "unassigned",
    category,
    createdAt: now,
    updatedAt: now,
  };
  store.notes.unshift(note);
  saveLocalStore(store);
  return { note, categories: store.categories };
}

export async function updateNote(noteId, draft) {
  if (storageMode === "file") {
    const response = await fetch(`/api/notes/${encodeURIComponent(noteId)}`, {
      method: "PUT",
      headers: API_HEADERS,
      body: JSON.stringify(draft),
    });
    if (!response.ok) {
      throw new Error(await parseError(response, "Could not update note."));
    }
    return response.json();
  }

  const store = loadLocalStore();
  const target = store.notes.find((n) => n.id === noteId);
  if (!target) throw new Error("Note not found.");
  const text = String(draft.text || "").trim();
  if (!text) throw new Error("Note text is required.");

  target.title = normalizeCategory(draft.title || "");
  target.text = text;
  target.period = draft.period || "unassigned";
  target.category = ensureLocalCategory(store.categories, draft.category || "");
  target.updatedAt = new Date().toISOString();
  saveLocalStore(store);
  return { note: target, categories: store.categories };
}

export async function deleteNote(noteId) {
  if (storageMode === "file") {
    const response = await fetch(`/api/notes/${encodeURIComponent(noteId)}`, {
      method: "DELETE",
      headers: { "X-Sutra-Client": "local" },
    });
    if (!response.ok) {
      throw new Error(await parseError(response, "Could not delete note."));
    }
    return response.json();
  }

  const store = loadLocalStore();
  store.notes = store.notes.filter((n) => n.id !== noteId);
  saveLocalStore(store);
  return { deleted: noteId };
}

export async function createCategory(name) {
  const cleaned = normalizeCategory(name);
  if (!cleaned) throw new Error("Category name is required.");
  if (cleaned.toLowerCase() === "uncategorized") {
    throw new Error("Reserved category name.");
  }

  if (storageMode === "file") {
    const response = await fetch("/api/categories", {
      method: "POST",
      headers: API_HEADERS,
      body: JSON.stringify({ name: cleaned }),
    });
    if (!response.ok) {
      throw new Error(await parseError(response, "Could not create category."));
    }
    return response.json();
  }

  const store = loadLocalStore();
  const canonical = ensureLocalCategory(store.categories, cleaned);
  saveLocalStore(store);
  return { category: canonical, categories: store.categories };
}

export async function deleteCategory(name) {
  if (storageMode === "file") {
    const response = await fetch(`/api/categories/${encodeURIComponent(name)}`, {
      method: "DELETE",
      headers: { "X-Sutra-Client": "local" },
    });
    if (!response.ok) {
      throw new Error(await parseError(response, "Could not remove category."));
    }
    return response.json();
  }

  const store = loadLocalStore();
  store.categories = store.categories.filter((c) => c.toLowerCase() !== name.toLowerCase());
  for (const note of store.notes) {
    if (String(note.category || "").toLowerCase() === name.toLowerCase()) {
      note.category = "Uncategorized";
    }
  }
  saveLocalStore(store);
  return { deleted: name, categories: store.categories };
}
