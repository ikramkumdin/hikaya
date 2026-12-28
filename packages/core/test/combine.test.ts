import { describe, expect, it } from 'vitest';
import { combineJournals, createEntry, createJournal, paginate, BUILT_IN_TEMPLATES } from '../src';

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
