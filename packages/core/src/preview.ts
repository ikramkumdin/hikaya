/**
 * Layout preview: while someone edits a memory that has no photos or no story yet, show the
 * chosen page layout with placeholder photo frames and a faint sample story. Used only for the
 * on-screen preview of the memory being edited, never for the PDF.
 */
import type { EntryLayout, Journal, PhotoRef } from './types';

export const GHOST_REF = 'ghost_';
/** paragraphs that start with this mark are drawn as faint placeholder text */
export const GHOST_MARK = '\u2063';

// grid: a row of two under the story, then a full 2×2 grid on the next page
const GHOST_PHOTOS: Record<EntryLayout, number> = { hero: 1, 'full-bleed': 1, 'side-by-side': 1, grid: 6, 'text-first': 2 };

const GHOST_TEXT = [
  'Your story for this day goes here. Write what happened, where you went and who you were with.',
  'Add what you saw, heard and tasted, and how it felt. Leave an empty line between paragraphs.',
].map((p) => GHOST_MARK + p).join('\n\n');

export const isGhost = (p: PhotoRef) => p.ref.startsWith(GHOST_REF);

export function withLayoutPreview(journal: Journal, entryId: string | null): Journal {
  const e = entryId ? journal.entries.find((x) => x.id === entryId) : undefined;
  if (!e || (e.photos.length && e.text.trim())) return journal;
  const photos: PhotoRef[] = e.photos.length
    ? e.photos
    : Array.from({ length: GHOST_PHOTOS[e.layout] ?? 1 }, (_, i) => ({ id: `${GHOST_REF}${e.id}_${i}`, ref: `${GHOST_REF}${i}`, width: 1500, height: 1000 }));
  // the grid needs room for all four frames on its first page, so its sample story is one short paragraph
  const text = e.text.trim() ? e.text : e.layout === 'grid' ? GHOST_TEXT.split('\n\n')[0] : GHOST_TEXT;
  return { ...journal, entries: journal.entries.map((x) => (x.id === e.id ? { ...x, photos, text } : x)) };
}
