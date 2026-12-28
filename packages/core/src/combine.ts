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
        titlePage: true,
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

/** A memory that works as a trip's title page (as made by combining with title pages): one full-page photo and a line or two. */
export function isTitlePage(e: JournalEntry): boolean {
  if (e.titlePage) return true;
  return e.layout === 'full-bleed' && e.photos.length <= 1 && e.text.trim().length < 160 && e.text.split(/\n\s*\n/).length <= 2;
}

/** Where a trip could split into separate trips: at title pages, and where more than `gapDays` pass between memories. */
export function suggestBreaks(trip: Journal, gapDays = 3): number[] {
  const out: number[] = [];
  let last: string | undefined;
  trip.entries.forEach((e, i) => {
    if (i === 0) return;
    const gap = e.date && last ? (Date.parse(e.date) - Date.parse(last)) / 864e5 : 0;
    if (isTitlePage(e) || gap > gapDays) out.push(i);
    if (e.date) last = e.date;
  });
  return out;
}

/**
 * Split one trip into several. A new trip starts at each index in `breaks`. A part that begins with a title page takes
 * its name, place, cover and subtitle from it (and the title page itself is dropped). The original is not changed.
 */
export function splitTrip(trip: Journal, breaks: number[], names: string[] = []): Journal[] {
  const cuts = [...new Set([0, ...breaks.filter((b) => b > 0 && b < trip.entries.length)])].sort((a, b) => a - b);
  const now = new Date().toISOString();
  return cuts.map((start, k) => {
    let part = trip.entries.slice(start, cuts[k + 1] ?? trip.entries.length);
    const head = part[0] && isTitlePage(part[0]) ? part[0] : undefined;
    if (head && part.length > 1) part = part.slice(1);
    const dates = part.map((e) => e.date).filter((d): d is string => !!d).sort();
    const lines = head?.text.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean) ?? [];
    const subtitle = lines.find((t) => !/\d{4}/.test(t) || t.length > 40);
    const cover = head?.photos[0] ?? part.find((e) => e.photos.length)?.photos[0];
    return {
      id: uid('j_'),
      title: names[k]?.trim() || head?.title || part[0]?.location || part[0]?.title || `${trip.title} ${k + 1}`,
      subtitle,
      destination: head?.location ?? part.find((e) => e.location)?.location,
      author: trip.author,
      startDate: dates[0] ?? head?.date,
      endDate: dates.at(-1) && dates.at(-1) !== dates[0] ? dates.at(-1) : undefined,
      coverPhoto: cover ? { ...cover } : undefined,
      templateId: trip.templateId,
      entries: part.map((e) => structuredClone(e)),
      createdAt: now,
      updatedAt: now,
    };
  });
}
