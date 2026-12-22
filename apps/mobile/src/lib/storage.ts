/**
 * Local-first storage on the phone.
 *   Documents/journals/<id>.json   one file per journal
 *   Documents/templates.json       custom templates
 *   Documents/photos/<id>.jpg      full size (max 2400 px) for the PDF
 *   Documents/photos/<id>_s.jpg    small copy (900 px) for fast previews
 * Photo refs store only the id, never an absolute path (iOS changes the container path on updates).
 */
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { placeholderPhoto, uid, type BookTemplate, type Journal, type JournalBundle, type PhotoRef } from '@tj/core';

const root = Paths.document;
const journalsDir = new Directory(root, 'journals');
const photosDir = new Directory(root, 'photos');
const templatesFile = new File(root, 'templates.json');
const settingsFile = new File(root, 'settings.json');

function ensureDirs() {
  if (!journalsDir.exists) journalsDir.create({ intermediates: true });
  if (!photosDir.exists) photosDir.create({ intermediates: true });
}

// ---------------------------------------------------------------- journals & templates

export async function loadAll(): Promise<{ journals: Journal[]; templates: BookTemplate[] }> {
  ensureDirs();
  const journals: Journal[] = [];
  for (const item of journalsDir.list()) {
    if (item instanceof File && item.name.endsWith('.json')) {
      try {
        journals.push(JSON.parse(await item.text()) as Journal);
      } catch {
        // skip a damaged file instead of failing the whole app
      }
    }
  }
  let templates: BookTemplate[] = [];
  if (templatesFile.exists) {
    try {
      templates = JSON.parse(await templatesFile.text()) as BookTemplate[];
    } catch {
      templates = [];
    }
  }
  return { journals, templates };
}

export async function writeJournal(j: Journal) {
  ensureDirs();
  const f = new File(journalsDir, `${j.id}.json`);
  if (!f.exists) f.create();
  await f.write(JSON.stringify(j));
}

export function removeJournalFile(j: Journal, stillUsed: Set<string>) {
  const f = new File(journalsDir, `${j.id}.json`);
  if (f.exists) f.delete();
  for (const p of [j.coverPhoto, ...j.entries.flatMap((e) => e.photos)]) {
    if (!p || stillUsed.has(p.ref) || p.ref.startsWith('sample_')) continue;
    for (const name of [`${p.ref}.jpg`, `${p.ref}_s.jpg`]) {
      const pf = new File(photosDir, name);
      if (pf.exists) pf.delete();
    }
  }
}

export interface Settings {
  name: string;
}

export async function loadSettings(): Promise<Settings> {
  try {
    return { name: '', ...(settingsFile.exists ? (JSON.parse(await settingsFile.text()) as Partial<Settings>) : {}) };
  } catch {
    return { name: '' };
  }
}

export async function writeSettings(st: Settings) {
  if (!settingsFile.exists) settingsFile.create();
  await settingsFile.write(JSON.stringify(st));
}

export async function writeTemplates(list: BookTemplate[]) {
  if (!templatesFile.exists) templatesFile.create();
  await templatesFile.write(JSON.stringify(list));
}

// ---------------------------------------------------------------- photos

const FULL = 2400;
const SMALL = 900;

async function resizedCopy(uri: string, w: number, h: number, max: number, dest: File, quality: number) {
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(w, h) > max) ctx.resize(w >= h ? { width: max } : { height: max });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: quality });
  if (dest.exists) dest.delete();
  new File(out.uri).move(dest);
  return { width: out.width, height: out.height };
}

/** Copy a picked photo into the app (full + small). */
export async function importPhoto(uri: string, width: number, height: number): Promise<PhotoRef> {
  ensureDirs();
  const id = uid('p_');
  const full = await resizedCopy(uri, width, height, FULL, new File(photosDir, `${id}.jpg`), 0.86);
  await resizedCopy(new File(photosDir, `${id}.jpg`).uri, full.width, full.height, SMALL, new File(photosDir, `${id}_s.jpg`), 0.75);
  return { id, ref: id, width: full.width, height: full.height };
}

/** URI to show a photo in <Image>. */
export function photoUri(ref: string, size: 'small' | 'full' = 'small'): string {
  if (ref.startsWith('sample_')) return placeholderPhoto(Number(ref.slice(7)) || 0);
  const f = new File(photosDir, size === 'small' ? `${ref}_s.jpg` : `${ref}.jpg`);
  return f.exists ? f.uri : new File(photosDir, `${ref}.jpg`).uri;
}

const b64Cache = new Map<string, string>();

/** Data URLs for the book HTML (WebView preview uses small, the PDF uses full size). */
export async function photoDataUrls(photos: PhotoRef[], size: 'small' | 'full'): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const p of photos) {
    if (p.ref.startsWith('sample_')) {
      out[p.id] = placeholderPhoto(Number(p.ref.slice(7)) || 0);
      continue;
    }
    const key = `${p.ref}:${size}`;
    let data = size === 'small' ? b64Cache.get(key) : undefined;
    if (!data) {
      const f = new File(photosDir, size === 'small' ? `${p.ref}_s.jpg` : `${p.ref}.jpg`);
      const file = f.exists ? f : new File(photosDir, `${p.ref}.jpg`);
      if (!file.exists) continue;
      data = `data:image/jpeg;base64,${await file.base64()}`;
      if (size === 'small') b64Cache.set(key, data);
    }
    out[p.id] = data;
  }
  return out;
}

// ---------------------------------------------------------------- bundles

export async function writeBundle(j: Journal, templates: BookTemplate[], fileName: string): Promise<string> {
  const photos: Record<string, string> = {};
  for (const p of [j.coverPhoto, ...j.entries.flatMap((e) => e.photos)]) {
    if (!p || photos[p.ref] || p.ref.startsWith('sample_')) continue;
    const f = new File(photosDir, `${p.ref}.jpg`);
    if (f.exists) photos[p.ref] = `data:image/jpeg;base64,${await f.base64()}`;
  }
  const bundle: JournalBundle = { format: 'travel-journal', version: 1, journal: j, templates: templates.filter((t) => t.id === j.templateId), photos };
  const out = new File(Paths.cache, fileName);
  if (out.exists) out.delete();
  out.create();
  await out.write(JSON.stringify(bundle));
  return out.uri;
}

export async function readBundle(uri: string): Promise<{ journal: Journal; templates: BookTemplate[] }> {
  ensureDirs();
  const bundle = JSON.parse(await new File(uri).text()) as JournalBundle;
  if (bundle.format !== 'travel-journal' || !bundle.journal) throw new Error('This is not a Travel Journal file.');
  const remap = new Map<string, PhotoRef>();
  const all = [bundle.journal.coverPhoto, ...bundle.journal.entries.flatMap((e) => e.photos)].filter(Boolean) as PhotoRef[];
  for (const p of all) {
    if (remap.has(p.ref)) continue;
    const data = bundle.photos[p.ref];
    if (!data) continue;
    const id = uid('p_');
    const full = new File(photosDir, `${id}.jpg`);
    full.create();
    await full.write(data.slice(data.indexOf(',') + 1), { encoding: 'base64' });
    await resizedCopy(full.uri, p.width, p.height, SMALL, new File(photosDir, `${id}_s.jpg`), 0.75);
    remap.set(p.ref, { ...p, ref: id });
  }
  const fix = (p?: PhotoRef) => (p ? { ...p, ref: remap.get(p.ref)?.ref ?? p.ref } : p);
  const now = new Date().toISOString();
  return {
    templates: bundle.templates ?? [],
    journal: {
      ...bundle.journal,
      id: uid('j_'),
      coverPhoto: fix(bundle.journal.coverPhoto),
      entries: bundle.journal.entries.map((e) => ({ ...e, photos: e.photos.map((p) => fix(p)!) })),
      updatedAt: now,
    },
  };
}
