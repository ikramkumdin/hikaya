'use client';
/**
 * Local-first storage in the browser (IndexedDB). The database keeps its original name so existing journals stay.
 * journals: Journal JSON · photos: { id, blob } · templates: custom BookTemplate JSON
 */
import type { BookTemplate, Journal, JournalBundle, PhotoRef } from '@tj/core';
import { uid, placeholderPhoto } from '@tj/core';
import { demoPhotoUrl } from './demo';
import { keepStorage } from './backup';

const DB_NAME = 'travel-journal';
const VERSION = 1;
type Store = 'journals' | 'photos' | 'templates';

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of ['journals', 'photos', 'templates'] as Store[]) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        t.oncomplete = () => resolve(req.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

// ---------------------------------------------------------------- journals

export async function listJournals(): Promise<Journal[]> {
  const all = await tx<Journal[]>('journals', 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export const getJournal = (id: string) => tx<Journal | undefined>('journals', 'readonly', (s) => s.get(id));
let askedToKeep = false;
export async function saveJournal(j: Journal) {
  await tx('journals', 'readwrite', (s) => s.put(j));
  // after the first real save, ask the browser to keep this app's data (browsers grant it more readily once data exists)
  if (!askedToKeep) {
    askedToKeep = true;
    keepStorage();
  }
}

export async function deleteJournal(j: Journal) {
  await tx('journals', 'readwrite', (s) => s.delete(j.id));
  // remove photos that no other journal uses
  const others = await listJournals();
  const used = new Set(others.flatMap(photoIds));
  for (const id of photoIds(j)) if (!used.has(id)) await tx('photos', 'readwrite', (s) => s.delete(id));
}

function photoIds(j: Journal) {
  return [j.coverPhoto, ...j.entries.flatMap((e) => e.photos)].filter(Boolean).map((p) => p!.ref);
}

// ---------------------------------------------------------------- templates

export const listCustomTemplates = () => tx<BookTemplate[]>('templates', 'readonly', (s) => s.getAll());
export const saveTemplate = (t: BookTemplate) => tx('templates', 'readwrite', (s) => s.put(t));
export const deleteTemplate = (id: string) => tx('templates', 'readwrite', (s) => s.delete(id));

// ---------------------------------------------------------------- photos

const MAX_EDGE = 2400; // big enough for a 300 dpi A5 page, small enough to stay fast

/** Resize, store, and return a PhotoRef. */
export async function addPhoto(file: Blob): Promise<PhotoRef> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not read photo'))), 'image/jpeg', 0.88));
  const id = uid('p_');
  await tx('photos', 'readwrite', (s) => s.put({ id, blob }));
  return { id, ref: id, width: w, height: h };
}

const urlCache = new Map<string, string>();

export async function photoUrl(ref: string): Promise<string> {
  const hit = urlCache.get(ref);
  if (hit) return hit;
  if (ref.startsWith('sample_')) return demoPhotoUrl(ref) ?? placeholderPhoto(Number(ref.slice(7)) || 0);
  const row = await tx<{ id: string; blob: Blob } | undefined>('photos', 'readonly', (s) => s.get(ref));
  if (!row) return '';
  const url = URL.createObjectURL(row.blob);
  urlCache.set(ref, url);
  return url;
}

export async function photoUrls(photos: PhotoRef[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(photos.map(async (p) => (out[p.id] = await photoUrl(p.ref))));
  return out;
}

// ---------------------------------------------------------------- bundles (move a journal between devices)

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

export async function exportBundle(j: Journal, templates: BookTemplate[]): Promise<Blob> {
  return new Blob([JSON.stringify(await bundleOf(j, templates))], { type: 'application/json' });
}

async function bundleOf(j: Journal, templates: BookTemplate[]): Promise<JournalBundle> {
  const photos: Record<string, string> = {};
  for (const p of [j.coverPhoto, ...j.entries.flatMap((e) => e.photos)]) {
    if (!p || photos[p.ref]) continue;
    const row = await tx<{ blob: Blob } | undefined>('photos', 'readonly', (s) => s.get(p.ref));
    if (row) photos[p.ref] = await blobToDataUrl(row.blob);
  }
  return { format: 'travel-journal', version: 1, journal: j, templates: templates.filter((t) => t.id === j.templateId && !t.builtIn), photos };
}

// ---------------------------------------------------------------- full backup (every journal + photos in one file)

export interface Backup {
  format: 'hikaya-backup';
  version: 1;
  createdAt: string;
  bundles: JournalBundle[];
}

export async function exportBackup(templates: BookTemplate[]): Promise<{ blob: Blob; count: number }> {
  const journals = await listJournals();
  const bundles: JournalBundle[] = [];
  for (const j of journals) bundles.push(await bundleOf(j, templates));
  const backup: Backup = { format: 'hikaya-backup', version: 1, createdAt: new Date().toISOString(), bundles };
  return { blob: new Blob([JSON.stringify(backup)], { type: 'application/json' }), count: journals.length };
}

/** Import a single .journal.json or a full Hikaya backup. Returns the journals that were added. */
export async function importFile(file: Blob): Promise<Journal[]> {
  let data: { format?: string; bundles?: JournalBundle[] };
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('This file could not be read. Choose a .journal.json file or a Hikaya backup.');
  }
  if (data.format === 'hikaya-backup') {
    const out: Journal[] = [];
    for (const b of data.bundles ?? []) out.push(await importBundleData(b));
    return out;
  }
  return [await importBundleData(data as unknown as JournalBundle)];
}

export async function importBundle(file: Blob): Promise<Journal> {
  const [j] = await importFile(file);
  return j;
}

async function importBundleData(bundle: JournalBundle): Promise<Journal> {
  if (bundle.format !== 'travel-journal' || !bundle.journal) throw new Error('This is not a Hikaya journal file.');
  const remap = new Map<string, string>();
  for (const [ref, dataUrl] of Object.entries(bundle.photos)) {
    const blob = await (await fetch(dataUrl)).blob();
    const id = uid('p_');
    await tx('photos', 'readwrite', (s) => s.put({ id, blob }));
    remap.set(ref, id);
  }
  const fix = (p?: PhotoRef) => (p ? { ...p, ref: remap.get(p.ref) ?? p.ref } : p);
  for (const t of bundle.templates ?? []) await saveTemplate(t);
  const now = new Date().toISOString();
  const j: Journal = {
    ...bundle.journal,
    id: uid('j_'),
    coverPhoto: fix(bundle.journal.coverPhoto),
    entries: bundle.journal.entries.map((e) => ({ ...e, photos: e.photos.map((p) => fix(p)!) })),
    updatedAt: now,
  };
  await saveJournal(j);
  return j;
}
