/** A tiny app-wide store: journals + custom templates, persisted to files. */
import { useEffect, useSyncExternalStore } from 'react';
import { BUILT_IN_TEMPLATES, findTemplate, touch, type BookTemplate, type Journal } from '@tj/core';
import { loadAll, loadSettings, removeJournalFile, writeJournal, writeSettings, writeTemplates, type Settings } from './storage';

interface State {
  ready: boolean;
  journals: Journal[];
  templates: BookTemplate[]; // custom only
  settings: Settings;
}

let state: State = { ready: false, journals: [], templates: [], settings: { name: '' } };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (s: Partial<State>) => {
  state = { ...state, ...s };
  emit();
};

let loading: Promise<void> | null = null;
export function ensureLoaded() {
  if (!loading) {
    loading = Promise.all([loadAll(), loadSettings()]).then(([{ journals, templates }, settings]) => set({ ready: true, journals, templates, settings }));
  }
  return loading;
}

const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
let tplTimer: ReturnType<typeof setTimeout> | null = null;

export const store = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  async addJournal(j: Journal) {
    set({ journals: [j, ...state.journals] });
    await writeJournal(j);
  },
  /** Update in memory now, write to disk shortly after (debounced per journal). */
  updateJournal(id: string, fn: (j: Journal) => Journal) {
    let next: Journal | undefined;
    set({
      journals: state.journals.map((j) => {
        if (j.id !== id) return j;
        next = touch(fn(j));
        return next;
      }),
    });
    if (!next) return;
    const t = saveTimers.get(id);
    if (t) clearTimeout(t);
    const snapshot = next;
    saveTimers.set(id, setTimeout(() => void writeJournal(snapshot), 400));
  },
  deleteJournal(j: Journal) {
    const rest = state.journals.filter((x) => x.id !== j.id);
    const used = new Set(rest.flatMap((x) => [x.coverPhoto, ...x.entries.flatMap((e) => e.photos)]).filter(Boolean).map((p) => p!.ref));
    set({ journals: rest });
    removeJournalFile(j, used);
  },
  async saveTemplate(t: BookTemplate) {
    const exists = state.templates.some((x) => x.id === t.id);
    const templates = exists ? state.templates.map((x) => (x.id === t.id ? t : x)) : [...state.templates, t];
    set({ templates });
    await writeTemplates(templates);
  },
  setSettings(next: Partial<Settings>) {
    const settings = { ...state.settings, ...next };
    set({ settings });
    void writeSettings(settings);
  },
  /** Save a template now in memory, and to disk shortly after (used while dragging design controls). */
  previewTemplate(t: BookTemplate) {
    const exists = state.templates.some((x) => x.id === t.id);
    set({ templates: exists ? state.templates.map((x) => (x.id === t.id ? t : x)) : [...state.templates, t] });
    if (tplTimer) clearTimeout(tplTimer);
    tplTimer = setTimeout(() => void writeTemplates(state.templates), 500);
  },
  async deleteTemplate(id: string) {
    const templates = state.templates.filter((x) => x.id !== id);
    set({ templates });
    await writeTemplates(templates);
  },
};

export function useStore() {
  const s = useSyncExternalStore(store.subscribe, store.get, store.get);
  useEffect(() => {
    void ensureLoaded();
  }, []);
  return s;
}

export function useJournal(id: string | undefined) {
  const s = useStore();
  return { ready: s.ready, journal: s.journals.find((j) => j.id === id) };
}

export function useTemplates() {
  const s = useStore();
  return {
    custom: s.templates,
    all: [...BUILT_IN_TEMPLATES, ...s.templates],
    find: (id: string) => findTemplate(id, s.templates),
  };
}

export function sortedJournals(list: Journal[]) {
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
