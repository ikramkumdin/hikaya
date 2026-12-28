import { describe, expect, it } from 'vitest';
import { bookOfTrips, combineJournals, createEntry, createJournal, paginate, splitTrip, suggestBreaks, BUILT_IN_TEMPLATES, type TripBook } from '../src';

const photo = (id: string) => ({ id, ref: `p_${id}`, width: 1200, height: 800 });
const a = createJournal({ title: 'Danakil', destination: 'Afar', startDate: '2026-03-01', endDate: '2026-03-04', coverPhoto: photo('ca'), entries: [createEntry(undefined, { title: 'Dallol', date: '2026-03-02', photos: [photo('a1')] })] });
const b = createJournal({ title: 'Wenchi', destination: 'Oromia', startDate: '2026-01-10', entries: [createEntry(undefined, { title: 'Crater lake', date: '2026-01-10' }), createEntry(undefined, { title: 'Monastery', date: '2026-01-11' })] });

describe('combine journeys', () => {
  it('puts the oldest trip first, with a title page for each journey', () => {
    const j = combineJournals([a, b], { title: 'Ethiopia 2026', templateId: BUILT_IN_TEMPLATES[0].id, chapterPages: true });
    expect(j.entries.map((e) => e.title)).toEqual(['Wenchi', 'Crater lake', 'Monastery', 'Danakil', 'Dallol']);
    expect(j.entries[3].layout).toBe('full-bleed');
    expect(j.entries[3].photos[0].ref).toBe('p_ca');
    expect(j.startDate).toBe('2026-01-10');
    expect(j.endDate).toBe('2026-03-04');
    expect(j.destination).toBe('Oromia · Afar');
  });
  it('keeps the originals unchanged and gives memories new ids', () => {
    const before = JSON.stringify([a, b]);
    const j = combineJournals([a, b], { title: 'X', templateId: BUILT_IN_TEMPLATES[0].id, keepOrder: true });
    expect(JSON.stringify([a, b])).toBe(before);
    expect(j.entries.map((e) => e.title)).toEqual(['Dallol', 'Crater lake', 'Monastery']);
    expect(new Set([...a.entries, ...b.entries].map((e) => e.id)).has(j.entries[0].id)).toBe(false);
    expect(j.entries[0].photos[0].ref).toBe('p_a1');
  });
  it('makes a book that paginates', () => {
    const j = combineJournals([a, b], { title: 'Ethiopia 2026', templateId: BUILT_IN_TEMPLATES[0].id, chapterPages: true });
    for (const t of BUILT_IN_TEMPLATES) expect(paginate(j, t).pages.length % 2).toBe(0);
  });
});

describe('a journal of trips', () => {
  const book: TripBook = { id: 'b1', title: 'Ethiopia 2026', templateId: BUILT_IN_TEMPLATES[0].id, tripIds: [a.id, b.id, 'gone'], order: 'date', chapterPages: true, createdAt: '2026-01-01', updatedAt: '2026-01-01' };
  it('is built from the trips it points at, with the same ids every time', () => {
    const x = bookOfTrips(book, [a, b]);
    const y = bookOfTrips(book, [a, b]);
    expect(x.id).toBe('b1');
    expect(x.entries.map((e) => e.id)).toEqual(y.entries.map((e) => e.id));
    expect(x.entries.map((e) => e.title)).toEqual(['Wenchi', 'Crater lake', 'Monastery', 'Danakil', 'Dallol']);
  });
  it('follows your order when you set one, and shows a trip edit right away', () => {
    const edited = { ...a, entries: [...a.entries, createEntry(undefined, { title: 'Salt caravan' })] };
    const x = bookOfTrips({ ...book, order: 'custom', chapterPages: false }, [edited, b]);
    expect(x.entries.map((e) => e.title)).toEqual(['Dallol', 'Salt caravan', 'Crater lake', 'Monastery']);
  });
});

describe('turn a trip into several (and back)', () => {
  const tpl = BUILT_IN_TEMPLATES[0].id;
  it('splits a combined book back into its trips at the title pages', () => {
    const big = combineJournals([a, b], { title: 'Ethiopia 2026', templateId: tpl, chapterPages: true });
    expect(suggestBreaks(big)).toEqual([3]);
    const parts = splitTrip(big, suggestBreaks(big));
    expect(parts.map((p) => p.title)).toEqual(['Wenchi', 'Danakil']);
    expect(parts[0].entries.map((e) => e.title)).toEqual(['Crater lake', 'Monastery']);
    expect(parts[1].coverPhoto?.ref).toBe('p_ca');
    expect(parts[1].destination).toBe('Afar');
    expect(parts[0].startDate).toBe('2026-01-10');
  });
  it('suggests a break where weeks pass between memories, and uses your names', () => {
    const t = createJournal({ title: 'Year', entries: [createEntry(undefined, { title: 'A', date: '2026-01-01' }), createEntry(undefined, { title: 'B', date: '2026-01-02' }), createEntry(undefined, { title: 'C', date: '2026-02-10' })] });
    expect(suggestBreaks(t)).toEqual([2]);
    const parts = splitTrip(t, [2], ['Gondar', 'Bale']);
    expect(parts.map((p) => [p.title, p.entries.length])).toEqual([['Gondar', 2], ['Bale', 1]]);
    expect(parts[0].endDate).toBe('2026-01-02');
  });
});
