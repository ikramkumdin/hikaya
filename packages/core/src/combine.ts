import type { Journal, JournalEntry, TripBook } from './types';
import { uid } from './factory';
import { formatRange } from './render';

export interface CombineOptions {
  title: string;
  subtitle?: string;
  author?: string;
  templateId: string;
  /** a full-photo title page before each journey's memories (its cover, name, place and dates) */
  chapterPages?: boolean;
  /** keep the order given; otherwise oldest trip first */
  keepOrder?: boolean;
  /** ids made from the trip and memory ids (the same every time), for a journal that is rebuilt on each view */
  stableIds?: boolean;
  id?: string;
}

const startOf = (j: Journal) => j.startDate || j.entries.map((e) => e.date).filter(Boolean).sort()[0] || j.createdAt.slice(0, 10);
const endOf = (j: Journal) => j.endDate || j.entries.map((e) => e.date).filter(Boolean).sort().at(-1) || startOf(j);

/**
 * One book from several journeys. The originals are not changed. Memories keep their photos (the same stored photos,
 * so nothing is copied); every memory gets a new id so the new book can be edited on its own.
 */
export function combineJournals(journals: Journal[], o: CombineOptions): Journal {
  const list = o.keepOrder ? journals : [...journals].sort((a, b) => startOf(a).localeCompare(startOf(b)));
  const entries: JournalEntry[] = [];
  for (const j of list) {
    if (o.chapterPages) {
      const cover = j.coverPhoto ?? j.entries.find((e) => e.photos.length)?.photos[0];
      entries.push({
        id: o.stableIds ? `ch_${j.id}` : uid('e_'),
        title: j.title || 'Untitled journey',
        date: startOf(j),
        location: j.destination,
        text: [j.subtitle, formatRange(j.startDate, j.endDate)].filter(Boolean).join('\n\n'),
        photos: cover ? [{ ...cover, id: o.stableIds ? `ch_${cover.id}` : uid('ph_') }] : [],
        layout: cover ? 'full-bleed' : 'text-first',
      });
    }
    for (const e of j.entries) entries.push({ ...structuredClone(e), id: o.stableIds ? `${j.id}~${e.id}` : uid('e_') });
  }
  const places = [...new Set(list.map((j) => j.destination).filter(Boolean))];
  const now = new Date().toISOString();
  const firstCover = list.find((j) => j.coverPhoto)?.coverPhoto;
  return {
    id: o.id ?? uid('j_'),
    title: o.title,
    subtitle: o.subtitle,
    author: o.author ?? list.find((j) => j.author)?.author,
    destination: places.length <= 3 ? places.join(' · ') : `${places.length} journeys`,
    startDate: list.length ? startOf(list[0]) : undefined,
    endDate: list.length ? list.map(endOf).sort().at(-1) : undefined,
    coverPhoto: firstCover ? { ...firstCover } : undefined,
    templateId: o.templateId,
    entries,
    createdAt: now,
    updatedAt: now,
  };
}

/** A journal (several trips) as one book to show or print. Trips it lists that no longer exist are skipped. */
export function bookOfTrips(b: TripBook, trips: Journal[]): Journal {
  const byId = new Map(trips.map((t) => [t.id, t]));
  const list = b.tripIds.map((id) => byId.get(id)).filter((t): t is Journal => !!t);
  const j = combineJournals(list, {
    id: b.id,
    title: b.title,
    subtitle: b.subtitle,
    author: b.author,
    templateId: b.templateId,
    chapterPages: b.chapterPages,
    keepOrder: b.order === 'custom',
    stableIds: true,
  });
  return { ...j, coverPhoto: b.coverPhoto ?? j.coverPhoto, dedication: b.dedication, createdAt: b.createdAt, updatedAt: [b.updatedAt, ...list.map((t) => t.updatedAt)].sort().at(-1)! };
}
