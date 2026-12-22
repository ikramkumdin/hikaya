import type { BookTemplate, EntryLayout, Journal, JournalEntry, PhotoRef } from './types';
import { BUILT_IN_TEMPLATES } from './templates';

export function uid(prefix = ''): string {
  const rnd = Math.random().toString(36).slice(2, 10);
  return `${prefix}${Date.now().toString(36)}${rnd}`;
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function createJournal(partial: Partial<Journal> = {}): Journal {
  const now = new Date().toISOString();
  return {
    id: uid('j_'),
    title: 'My Travel Journal',
    templateId: BUILT_IN_TEMPLATES[0].id,
    entries: [],
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

export function createEntry(template?: BookTemplate, partial: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: uid('e_'),
    title: '',
    date: today(),
    text: '',
    photos: [],
    layout: (template?.defaultLayout ?? 'hero') as EntryLayout,
    ...partial,
  };
}

/** Every photo used in a journal (cover + entries), for preparing render sources. */
export function allPhotos(j: Journal): PhotoRef[] {
  const out: PhotoRef[] = [];
  if (j.coverPhoto) out.push(j.coverPhoto);
  for (const e of j.entries) out.push(...e.photos);
  return out;
}

export function touch(j: Journal): Journal {
  return { ...j, updatedAt: new Date().toISOString() };
}

export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  const copy = [...arr];
  if (to < 0 || to >= copy.length) return copy;
  const [x] = copy.splice(from, 1);
  copy.splice(to, 0, x);
  return copy;
}

/** Plain JSON export/import so a journal can move between web and phone. */
export interface JournalBundle {
  format: 'travel-journal';
  version: 1;
  journal: Journal;
  templates: BookTemplate[];
  photos: Record<string, string>; // photo id → data URL
}
