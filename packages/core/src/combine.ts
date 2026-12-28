import type { Journal, JournalEntry } from './types';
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
        id: uid('e_'),
        title: j.title || 'Untitled journey',
        date: startOf(j),
        location: j.destination,
        text: [j.subtitle, formatRange(j.startDate, j.endDate)].filter(Boolean).join('\n\n'),
        photos: cover ? [{ ...cover, id: uid('ph_') }] : [],
        layout: cover ? 'full-bleed' : 'text-first',
      });
    }
    for (const e of j.entries) entries.push({ ...structuredClone(e), id: uid('e_') });
  }
  const places = [...new Set(list.map((j) => j.destination).filter(Boolean))];
  const now = new Date().toISOString();
  const firstCover = list.find((j) => j.coverPhoto)?.coverPhoto;
  return {
    id: uid('j_'),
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
