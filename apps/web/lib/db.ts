'use client';
/**
 * Local-first storage in the browser (IndexedDB). The database keeps its original name so existing journals stay.
 * journals: Journal JSON · photos: { id, blob } · templates: custom BookTemplate JSON
 */
import type { BookTemplate, Journal, JournalBundle, PhotoRef, TripBook } from '@tj/core';
import { uid, isBuiltInPhoto, builtInPlaceholder } from '@tj/core';
import { demoPhotoUrl } from './demo';
import { keepStorage } from './backup';

const DB_NAME = 'travel-journal';
const VERSION = 3;
/** previews: screen-sized copies of photos, so book previews stay light on phones */
/** books: journals (several trips in one book) */
type Store = 'journals' | 'photos' | 'templates' | 'previews' | 'books';

let dbPromise: Promise<IDBDatabase> | null = null;

/** Set by cloud.ts when you're signed in, so changes also go to your account (and missing photos come from it). */
export const sync: {
  journalSaved?: (j: Journal) => void;
  journalDeleted?: (id: string) => void;
  templateSaved?: (t: BookTemplate) => void;
  templateDeleted?: (id: string) => void;
  photoAdded?: (ref: string, blob: Blob) => void;
  bookSaved?: (b: TripBook) => void;
  bookDeleted?: (id: string) => void;
  missingPhoto?: (ref: string) => Promise<Blob | undefined>;
} = {};
/** tells open screens that journals changed (for example, from another device) */
export const announce = () => typeof window !== 'undefined' && window.dispatchEvent(new Event('hikaya:changed'));

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of ['journals', 'photos', 'templates', 'previews', 'books'] as Store[]) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      // another tab upgrading the database: let go so it can, and reopen on next use
      req.result.onversionchange = () => {
        req.result.close();
        dbPromise = null;
      };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
    // another Hikaya tab still has the old version open: it is asked to let go; if it can't, say so instead of waiting
    req.onblocked = () => setTimeout(() => reject(new Error('Another Hikaya tab is still open. Close the other Hikaya tabs and refresh this page.')), 4000);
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
  sync.journalSaved?.(j);
  // after the first real save, ask the browser to keep this app's data (browsers grant it more readily once data exists)
  if (!askedToKeep) {
    askedToKeep = true;
    keepStorage();
  }
}

export async function deleteJournal(j: Journal) {
  await removeJournalHere(j);
  sync.journalDeleted?.(j.id);
}

/* ── for cloud.ts: change this device's copy without sending it back to the account ── */
export const putJournalHere = (j: Journal) => tx('journals', 'readwrite', (s) => s.put(j));
export const putTemplateHere = (t: BookTemplate) => tx('templates', 'readwrite', (s) => s.put(t));
export const deleteTemplateHere = (id: string) => tx('templates', 'readwrite', (s) => s.delete(id));
export async function getPhotoBlob(ref: string) {
  return (await tx<{ id: string; blob: Blob } | undefined>('photos', 'readonly', (s) => s.get(ref)))?.blob;
}
export const putPhotoBlob = (ref: string, blob: Blob) => tx('photos', 'readwrite', (s) => s.put({ id: ref, blob }));
export async function removeJournalHere(j: Journal) {
  await tx('journals', 'readwrite', (s) => s.delete(j.id));
  // remove photos that no other journal uses
  const others = await listJournals();
  const used = new Set(others.flatMap(photoIds));
  for (const id of photoIds(j)) if (!used.has(id)) await deletePhoto(id);
}

function photoIds(j: Journal) {
  return [j.coverPhoto, ...j.entries.flatMap((e) => e.photos)].filter(Boolean).map((p) => p!.ref);
}

// ---------------------------------------------------------------- journals (several trips in one book)

export async function listBooks(): Promise<TripBook[]> {
  const all = await tx<TripBook[]>('books', 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export const getBook = (id: string) => tx<TripBook | undefined>('books', 'readonly', (s) => s.get(id));
export async function saveBook(b: TripBook) {
  await tx('books', 'readwrite', (s) => s.put(b));
  sync.bookSaved?.(b);
}
export async function deleteBook(id: string) {
  await tx('books', 'readwrite', (s) => s.delete(id));
  sync.bookDeleted?.(id);
}
export const putBookHere = (b: TripBook) => tx('books', 'readwrite', (s) => s.put(b));
export const deleteBookHere = (id: string) => tx('books', 'readwrite', (s) => s.delete(id));

// ---------------------------------------------------------------- templates

export const listCustomTemplates = () => tx<BookTemplate[]>('templates', 'readonly', (s) => s.getAll());
export async function saveTemplate(t: BookTemplate) {
  await tx('templates', 'readwrite', (s) => s.put(t));
  sync.templateSaved?.(t);
}
export async function deleteTemplate(id: string) {
  await tx('templates', 'readwrite', (s) => s.delete(id));
  sync.templateDeleted?.(id);
}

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
  sync.photoAdded?.(id, blob);
  return { id, ref: id, width: w, height: h };
}

const urlCache = new Map<string, string>();

export async function photoUrl(ref: string): Promise<string> {
  const hit = urlCache.get(ref);
  if (hit) return hit;
  if (isBuiltInPhoto(ref)) return demoPhotoUrl(ref) ?? builtInPlaceholder(ref);
  let blob = await getPhotoBlob(ref);
  if (!blob && sync.missingPhoto) {
    // made on another device: fetch it from your account once, then keep it here
    blob = await sync.missingPhoto(ref);
    if (blob) await putPhotoBlob(ref, blob);
  }
  if (!blob) return '';
  const url = URL.createObjectURL(blob);
  urlCache.set(ref, url);
  return url;
}

async function deletePhoto(id: string) {
  await tx('photos', 'readwrite', (s) => s.delete(id));
  await tx('previews', 'readwrite', (s) => s.delete(id));
}

/** Long edge of the screen copies: sharp on a phone or laptop, a quarter of the memory of the full photo. */
const PREVIEW_EDGE = 1200;
let previewQueue: Promise<unknown> = Promise.resolve();

/** A screen-sized copy of a photo (made once, then kept). Previews use these; the PDF uses the full photo. */
export async function previewUrl(ref: string): Promise<string> {
  const key = `pv:${ref}`;
  const hit = urlCache.get(key);
  if (hit) return hit;
  if (isBuiltInPhoto(ref)) return photoUrl(ref);
  const stored = await tx<{ id: string; blob: Blob } | undefined>('previews', 'readonly', (s) => s.get(ref));
  let blob = stored?.blob;
  if (!blob) {
    // one at a time, so a journal full of photos never decodes them all at once
    const job = previewQueue.then(async () => {
      const row = await tx<{ id: string; blob: Blob } | undefined>('photos', 'readonly', (s) => s.get(ref));
      if (!row) return undefined;
      const bitmap = await createImageBitmap(row.blob);
      const scale = Math.min(1, PREVIEW_EDGE / Math.max(bitmap.width, bitmap.height));
      if (scale === 1) {
        bitmap.close();
        return row.blob;
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const small = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.84));
      canvas.width = canvas.height = 0;
      if (!small) return row.blob;
      await tx('previews', 'readwrite', (s) => s.put({ id: ref, blob: small }));
      return small;
    });
    previewQueue = job.catch(() => undefined);
    blob = await job.catch(() => undefined);
  }
  if (!blob) return photoUrl(ref);
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  return url;
}

/** Image sources for a set of photos: screen copies by default, full photos for printing. */
export async function photoUrls(photos: PhotoRef[], full = false): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(photos.map(async (p) => (out[p.id] = await (full ? photoUrl(p.ref) : previewUrl(p.ref)))));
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

/**
 * What to do with journals that are already in the library: 'replace' them with the file's version,
 * keep both (the imported one is labelled "(copy)"), or 'cancel' and import nothing.
 * Asked once per file, before anything is written.
 */
export type ImportChoice = 'replace' | 'copy' | 'cancel';
export interface ImportClash {
  title: string;
  /** when the journal on this device was last edited */
  mine: string;
  /** when the journal in the file was last edited */
  theirs: string;
}

/** Import a single .journal.json or a full Hikaya backup. Returns the journals that were added or replaced. */
export async function importFile(file: Blob, onConflict: (clashes: ImportClash[]) => ImportChoice | Promise<ImportChoice> = () => 'copy'): Promise<Journal[]> {
  let data: { format?: string; bundles?: JournalBundle[] };
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('This file could not be read. Choose a .journal.json file or a Hikaya backup.');
  }
  const bundles = data.format === 'hikaya-backup' ? data.bundles ?? [] : [data as unknown as JournalBundle];
  for (const b of bundles) {
    if (b?.format !== 'travel-journal' || !b.journal) throw new Error('This is not a Hikaya journal file.');
  }
  const existing = new Map((await listJournals()).map((j) => [j.id, j]));
  const clashes = bundles.filter((b) => existing.has(b.journal.id));
  const choice = clashes.length
    ? await onConflict(clashes.map((b) => {
      const mine = existing.get(b.journal.id)!;
      return { title: mine.title || 'Untitled journal', mine: mine.updatedAt, theirs: b.journal.updatedAt };
    }))
    : 'copy';
  if (choice === 'cancel') return [];
  const out: Journal[] = [];
  for (const b of bundles) out.push(await importBundleData(b, existing.get(b.journal.id), choice));
  return out;
}

export async function importBundle(file: Blob): Promise<Journal> {
  const [j] = await importFile(file);
  return j;
}

async function importBundleData(bundle: JournalBundle, old: Journal | undefined, choice: Exclude<ImportChoice, 'cancel'>): Promise<Journal> {
  const remap = new Map<string, string>();
  for (const [ref, dataUrl] of Object.entries(bundle.photos ?? {})) {
    const blob = await (await fetch(dataUrl)).blob();
    const id = uid('p_');
    await tx('photos', 'readwrite', (s) => s.put({ id, blob }));
    remap.set(ref, id);
  }
  const fix = (p?: PhotoRef) => (p ? { ...p, ref: remap.get(p.ref) ?? p.ref } : p);
  const replace = !!old && choice === 'replace';
  // keep the file's id when nothing clashes, so importing the same file again is recognised
  const id = old && !replace ? uid('j_') : bundle.journal.id;
  let templateId = bundle.journal.templateId;
  const ownStyles = new Set((await listCustomTemplates()).map((t) => t.id));
  for (const t of bundle.templates ?? []) {
    if (t.builtIn) continue;
    if (ownStyles.has(t.id) && !replace) {
      // never overwrite a design that is already here (another journal may be using it): save the file's as a new one
      const copy = { ...t, id: `t_${id}` };
      await saveTemplate(copy);
      if (t.id === templateId) templateId = copy.id;
    } else {
      await saveTemplate(t);
    }
  }
  const now = new Date().toISOString();
  const j: Journal = {
    ...bundle.journal,
    id,
    title: old && !replace ? `${bundle.journal.title || 'Untitled journal'} (copy)` : bundle.journal.title,
    templateId,
    coverPhoto: fix(bundle.journal.coverPhoto),
    entries: bundle.journal.entries.map((e) => ({ ...e, photos: e.photos.map((p) => fix(p)!) })),
    updatedAt: now,
  };
  await saveJournal(j);
  if (replace && old) {
    // drop the replaced version's photos that nothing uses any more
    const used = new Set((await listJournals()).flatMap(photoIds));
    for (const pid of photoIds(old)) if (!used.has(pid)) await deletePhoto(pid);
  }
  return j;
}

/** when a trip happened: its start date, else its latest memory's date, else when it was made (for newest-first lists) */
export const tripDate = (j: Journal) => j.startDate || j.entries.map((e) => e.date).filter(Boolean).sort().at(-1) || j.createdAt.slice(0, 10);
export const newestFirst = (a: Journal, b: Journal) => tripDate(b).localeCompare(tripDate(a));

/** A journal's cover photo that still exists: its own, else the first of its trips' covers that does. */
export async function bookCover(b: TripBook, trips: Journal[]): Promise<{ photo?: PhotoRef; url?: string }> {
  const list = b.tripIds.map((id) => trips.find((t) => t.id === id)).filter((t): t is Journal => !!t);
  const tries = [b.coverPhoto, ...list.map((t) => t.coverPhoto ?? t.entries.find((e) => e.photos.length)?.photos[0])].filter((p): p is PhotoRef => !!p);
  for (const p of tries) {
    const url = await photoUrl(p.ref).catch(() => '');
    if (url) return { photo: p, url };
  }
  return {};
}
