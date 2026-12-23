/**
 * Layout preview: while someone edits a memory that has no photos or no story yet, show the
 * chosen page layout with placeholder photo frames and a faint sample story. Used only for the
 * on-screen preview of the memory being edited, never for the PDF.
 */
import type { EntryLayout, Journal, PhotoRef } from './types';

export const GHOST_REF = 'ghost_';
/** paragraphs that start with this mark are drawn as faint placeholder text */
export const GHOST_MARK = '\u2063';

const GHOST_PHOTOS: Record<EntryLayout, number> = { hero: 1, 'full-bleed': 1, 'side-by-side': 1, grid: 4, 'text-first': 1, gallery: 3, custom: 0 };

const GHOST_TEXT = [
  'Your story for this day goes here. Write what happened, where you went and who you were with.',
  'Add what you saw, heard and tasted, and how it felt. Leave an empty line between paragraphs.',
].map((p) => GHOST_MARK + p).join('\n\n');

export const isGhost = (p: PhotoRef) => p.ref.startsWith(GHOST_REF);

export function withLayoutPreview(journal: Journal, entryId: string | null): Journal {
  const e = entryId ? journal.entries.find((x) => x.id === entryId) : undefined;
  if (!e || e.layout === 'custom') return journal;
  const ghost = (i: number): PhotoRef => ({ id: `${GHOST_REF}${e.id}_${i}`, ref: `${GHOST_REF}${i}`, width: 1500, height: 1000 });
  // a photo grid with fewer than four photos shows empty frames for the rest, so its shape is clear
  const want = e.layout === 'grid' ? Math.max(4, Math.ceil(e.photos.length / 4) * 4) : e.photos.length ? 0 : GHOST_PHOTOS[e.layout] ?? 1;
  if (e.text.trim() && e.photos.length >= want) return journal;
  const photos = [...e.photos, ...Array.from({ length: Math.max(0, want - e.photos.length) }, (_, i) => ghost(i))];
  // the grid needs room for all four frames on its first page, so its sample story is one short paragraph
  const text = e.text.trim() ? e.text : e.layout === 'grid' ? GHOST_TEXT.split('\n\n')[0] : GHOST_TEXT;
  return { ...journal, entries: journal.entries.map((x) => (x.id === e.id ? { ...x, photos, text } : x)) };
}
