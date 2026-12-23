import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_TEMPLATES, SAMPLE_JOURNAL, paginate, flowText, metrics, splitParagraphs, renderBookHtml,
  samplePhotoSrc, customizeTemplate, createEntry, createJournal, formatRange, esc, findTemplate, type BookTemplate,
} from '../src';

const long = Array.from({ length: 40 }, (_, i) => `Paragraph ${i}: ` + 'The trail climbed slowly through the forest and the light changed every minute. '.repeat(3)).join('\n\n');

describe('pagination', () => {
  for (const t of BUILT_IN_TEMPLATES) {
    it(`${t.id}: every page fits and the book has an even page count`, () => {
      const j = { ...SAMPLE_JOURNAL, entries: [...SAMPLE_JOURNAL.entries, { ...SAMPLE_JOURNAL.entries[0], id: 'long', text: long }] };
      const book = paginate(j, t);
      const m = book.metrics;
      expect(book.pages.length % 2).toBe(0);
      expect(book.pages[0].kind).toBe('cover');
      expect(book.pages.at(-1)!.kind).toBe('back');
      for (const p of book.pages) {
        if (p.kind !== 'entry') continue;
        const used = p.blocks.reduce((s, b, i) => s + b.heightMm + (i ? 5 : 0), 0);
        expect(used).toBeLessThanOrEqual(m.contentH + 0.01);
      }
    });
  }

  it('keeps all the text, in order', () => {
    const t = BUILT_IN_TEMPLATES[0];
    const j = createJournal({ entries: [createEntry(t, { title: 'Long day', text: long, layout: 'text-first' })] });
    const book = paginate(j, t);
    const text = book.pages
      .flatMap((p) => (p.kind === 'entry' ? p.blocks : []))
      .flatMap((b) => (b.type === 'text' || b.type === 'side' ? b.paragraphs : []))
      .join(' ')
      .replace(/\s+/g, ' ');
    expect(text).toBe(splitParagraphs(long).join(' ').replace(/\s+/g, ' '));
  });

  it('contents page numbers point at the entry start pages', () => {
    const t = BUILT_IN_TEMPLATES[0];
    const book = paginate(SAMPLE_JOURNAL, t);
    const toc = book.pages.find((p) => p.kind === 'contents');
    expect(toc && toc.kind === 'contents').toBe(true);
    if (toc?.kind !== 'contents') return;
    for (const item of toc.items) {
      const page = book.pages[item.page - 1];
      expect(page.kind).toBe('entry');
      if (page.kind === 'entry') expect(page.entryId).toBe(item.entryId);
    }
  });

  it('flowText never returns more lines than fit', () => {
    const m = metrics(BUILT_IN_TEMPLATES[1]);
    const r = flowText(m, splitParagraphs(long), m.contentW, 50);
    expect(r.heightMm).toBeLessThanOrEqual(50);
    expect(r.rest.length).toBeGreaterThan(0);
  });

  it('handles an empty journal and entries without photos', () => {
    const t = BUILT_IN_TEMPLATES[2];
    const j = createJournal({ entries: [createEntry(t, { title: 'No photos', text: '', layout: 'full-bleed' })] });
    const book = paginate(j, t);
    expect(book.pages.some((p) => p.kind === 'entry')).toBe(true);
    expect(paginate(createJournal(), t).pages.length).toBe(4);
  });
});

describe('rendering', () => {
  it('upgrades custom templates saved by older versions', () => {
    const old = { ...customizeTemplate(BUILT_IN_TEMPLATES.find((x) => x.id === 'scrapbook')!, 'old') } as Record<string, unknown>;
    delete old.personality; delete old.weights; delete old.gridStyle; delete old.texture; delete old.chapterNumbers;
    const t = findTemplate('old', [old as unknown as BookTemplate]);
    expect(t.personality).toBe('scrapbook');
    expect(t.weights.heading).toBe(700);
    expect(() => renderBookHtml(SAMPLE_JOURNAL, old as unknown as BookTemplate, { photoSrc: {} })).not.toThrow();
  });

  it('draws each personality motif', () => {
    const html = (id: string) => renderBookHtml(SAMPLE_JOURNAL, BUILT_IN_TEMPLATES.find((x) => x.id === id)!, { photoSrc: samplePhotoSrc() });
    expect(html('adventure')).toContain('topo-layer');
    expect(html('adventure')).toContain('Stage 01');
    expect(html('adventure')).toContain('▲ 3,200 m');
    expect(html('scrapbook')).toContain('class="stamp"');
    expect(html('editorial')).toContain('mast-title');
    expect(html('editorial')).toContain('class="dropcap"');
    expect(html('minimal')).toContain('cover-gallery');
  });

  it('escapes user text', () => {
    const t = BUILT_IN_TEMPLATES[0];
    const j = createJournal({ title: '<script>alert(1)</script>', entries: [createEntry(t, { title: 'a & b', text: '<b>hi</b>' })] });
    const html = renderBookHtml(j, t, { photoSrc: {} });
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;b&gt;hi&lt;/b&gt;');
    expect(esc(`"'`)).toBe('&quot;&#39;');
  });

  it('custom templates change the output', () => {
    const t = customizeTemplate(BUILT_IN_TEMPLATES.find((x) => x.id === 'classic')!, 'mine');
    t.colors.page = '#123456';
    t.pageSize = 'A4';
    expect(t.builtIn).toBe(false);
    expect(t.basedOn).toBe('classic');
    const html = renderBookHtml(SAMPLE_JOURNAL, t, { photoSrc: samplePhotoSrc() });
    expect(html).toContain('#123456');
    expect(html).toContain('size: 210mm 297mm');
  });

  it('pairs Ethiopic fonts with the template fonts only when Amharic text is present', () => {
    const t = BUILT_IN_TEMPLATES.find((x) => x.id === 'editorial')!; // serif headings, sans body
    const plain = renderBookHtml(SAMPLE_JOURNAL, t, { photoSrc: {} });
    expect(plain).not.toContain('Ethiopic');
    const am = renderBookHtml({ ...SAMPLE_JOURNAL, title: 'የእንጦጦ ጉዞ' }, t, { photoSrc: {} });
    expect(am).toContain('Noto+Serif+Ethiopic');
    expect(am).toContain("'Noto Serif Ethiopic', serif");
    expect(am).toContain("'Noto Sans Ethiopic', sans-serif");
    expect(am).toContain('Noto+Sans+Ethiopic');
  });

  it('formats date ranges', () => {
    expect(formatRange('2026-12-12', '2026-12-18')).toBe('12 – 18 December 2026');
    expect(formatRange('2026-12-30', '2027-01-02')).toBe('30 Dec 2026 – 2 Jan 2027');
    expect(formatRange('2026-13-40', 'soon')).toBe('2026-13-40');
    expect(formatRange('2026-12', undefined)).toBe('December 2026');
  });
});

import { withLayoutPreview, isGhost } from '../src/preview';
import { renderPaginatedBook as renderForPreview } from '../src/render';

describe('layout preview', () => {
  it('fills only the edited, empty memory with placeholders, and never other memories', () => {
    const j = structuredClone(SAMPLE_JOURNAL);
    const empty = { ...j.entries[0], id: 'e_empty', title: 'Untitled', text: '', photos: [], layout: 'grid' as const };
    j.entries.push(empty);
    const out = withLayoutPreview(j, 'e_empty');
    const e = out.entries.find((x) => x.id === 'e_empty')!;
    expect(e.photos).toHaveLength(4);
    expect(e.photos.every(isGhost)).toBe(true);
    expect(e.text.length).toBeGreaterThan(40);
    expect(out.entries.filter((x) => x.id !== 'e_empty')).toEqual(j.entries.filter((x) => x.id !== 'e_empty'));
    expect(withLayoutPreview(j, null)).toBe(j);
  });
  it('draws placeholders as frames and faint text, not as real content', () => {
    const j = structuredClone(SAMPLE_JOURNAL);
    j.entries.push({ ...j.entries[0], id: 'e_empty', title: 'Untitled', text: '', photos: [], layout: 'hero' });
    const t = BUILT_IN_TEMPLATES[0];
    const pj = withLayoutPreview(j, 'e_empty');
    const html = renderForPreview(pj, t, paginate(pj, t), { photoSrc: {}, mode: 'screen' });
    expect(html).toContain('missing ghost');
    expect(html).toContain('class="ghost"');
    expect(html).not.toContain('\u2063');
  });
});

describe('grid and story-first layouts', () => {
  const t = BUILT_IN_TEMPLATES[0];
  const two = (layout: 'grid' | 'text-first') => {
    const j = structuredClone(SAMPLE_JOURNAL);
    j.entries = [{ ...j.entries[1], layout }];
    return j;
  };
  const photoBlocks = (j: typeof SAMPLE_JOURNAL) => paginate(j, t).pages.flatMap((p) => ('blocks' in p ? p.blocks ?? [] : [])).filter((b) => b.type === 'photos') as { arrangement: string; photos: unknown[] }[];
  it('look different with the same two photos', () => {
    expect(photoBlocks(two('grid')).map((b) => b.arrangement)).toEqual(['row']);
    expect(photoBlocks(two('text-first')).map((b) => b.arrangement)).toEqual(['single', 'single']);
  });
  it('the grid preview always shows four frames', () => {
    const out = withLayoutPreview(two('grid'), two('grid').entries[0].id);
    expect(out.entries[0].photos).toHaveLength(4);
    expect(out.entries[0].photos.filter(isGhost)).toHaveLength(2);
    expect(photoBlocks(out).map((b) => b.arrangement)).toEqual(['grid']);
  });
});

describe('book preview', () => {
  it('styles only the back cover page as the back cover, not the reverse side of each leaf', async () => {
    const { renderFlipbookHtml } = await import('../src/flipbook');
    const html = renderFlipbookHtml(SAMPLE_JOURNAL, BUILT_IN_TEMPLATES[0], { photoSrc: {}, webFonts: false });
    expect(html).toContain('.page.back {');
    expect(html).not.toMatch(/\n\.back \{/);
  });
});

describe('demo photos', () => {
  it('uses demo_ refs so older sample_N copies never pick up new pictures', async () => {
    const { demoRef, isBuiltInPhoto, builtInPlaceholder } = await import('../src');
    const refs = [SAMPLE_JOURNAL.coverPhoto!, ...SAMPLE_JOURNAL.entries.flatMap((e) => e.photos)].map((p) => p.ref);
    expect(refs.every((r) => r.startsWith('demo_'))).toBe(true);
    expect(demoRef(0)).toBe('demo_entoto');
    expect(isBuiltInPhoto('sample_3') && isBuiltInPhoto('demo_dallol') && !isBuiltInPhoto('p_abc')).toBe(true);
    expect(builtInPlaceholder('sample_3')).toMatch(/^data:image\/svg/);
  });
});

describe('custom pages', () => {
  const t = BUILT_IN_TEMPLATES[0];
  it('starts a memory switched to Custom with its title, photo and story', async () => {
    const { renderBookHtml } = await import('../src');
    const j = structuredClone(SAMPLE_JOURNAL);
    j.entries = [{ ...j.entries[1], layout: 'custom' }];
    const book = paginate(j, t);
    const entryPages = book.pages.filter((p) => p.kind === 'entry');
    expect(entryPages).toHaveLength(1);
    const html = renderBookHtml(j, t, { photoSrc: { [j.entries[0].photos[0].id]: 'x.jpg' } });
    expect(html).toContain('free-photo');
    expect(html).toContain('The Crater Lakes of Bishoftu');
    expect(html).toContain('Bishoftu is less than an hour');
  });
  it('places each box where the user put it, one book page per custom page', async () => {
    const { renderBookHtml } = await import('../src');
    const j = structuredClone(SAMPLE_JOURNAL);
    const e = { ...j.entries[1], layout: 'custom' as const };
    e.pages = [
      { id: 'p1', items: [{ id: 'a', kind: 'text', text: 'Hello <there>', x: 0.25, y: 0.5, w: 0.5, h: 0.1, size: 14 }] },
      { id: 'p2', items: [{ id: 'b', kind: 'photo', photoId: e.photos[1].id, x: 0, y: 0, w: 1, h: 1 }] },
    ];
    j.entries = [e];
    expect(paginate(j, t).pages.filter((p) => p.kind === 'entry')).toHaveLength(2);
    const html = renderBookHtml(j, t, { photoSrc: {} });
    expect(html).toContain('left:25%;top:50%;width:50%;height:10%');
    expect(html).toContain('Hello &lt;there&gt;');
    expect(html).toContain('font-size:14pt');
  });
});

describe('custom page placeholders', () => {
  it('never prints an empty photo frame', async () => {
    const { renderBookHtml } = await import('../src');
    const j = structuredClone(SAMPLE_JOURNAL);
    const e = { ...j.entries[1], layout: 'custom' as const, pages: [{ id: 'p', items: [{ id: 'f', kind: 'photo' as const, x: 0.1, y: 0.1, w: 0.5, h: 0.5 }] }] };
    j.entries = [e];
    expect(renderBookHtml(j, BUILT_IN_TEMPLATES[0], { photoSrc: {} })).not.toContain('class="free-item free-photo"');
  });
});

describe('full-page photos (gallery)', () => {
  const t = BUILT_IN_TEMPLATES[0];
  const P = (w: number, h: number, n: number) => ({ id: `g${n}`, ref: `g${n}`, width: w, height: h, caption: `c${n}` });
  it('opens on a portrait, gives portraits a page each and stacks landscapes in pairs', () => {
    const j = structuredClone(SAMPLE_JOURNAL);
    const photos = [P(4, 3, 1), P(3, 4, 2), P(4, 3, 3), P(3, 4, 4), P(4, 3, 5)];
    const label = (p: any) => p.gallery.photos.map((x: any) => x.id).join('+') + (p.gallery.panel ? ' panel' : '') + (p.gallery.story ? ' story' : '');
    // a short story goes under the first landscape photo
    j.entries = [{ ...j.entries[0], layout: 'gallery', text: 'A short day out.', highlight: '', photos }];
    let pages = paginate(j, t).pages.filter((p) => p.kind === 'entry') as any[];
    expect(pages[0].fullBleed.photo.id).toBe('g2');
    expect(pages.filter((p) => p.gallery).map(label)).toEqual(['g1 story', 'g3+g5', 'g4']);
    // a long story gets its own pages, then the photos: pairs, portraits, and a lone landscape over a panel
    j.entries = [{ ...j.entries[0], layout: 'gallery', text: 'word '.repeat(900), photos }];
    pages = paginate(j, t).pages.filter((p) => p.kind === 'entry') as any[];
    expect(pages.filter((p) => p.gallery).map(label)).toEqual(['g1+g3', 'g4', 'g5 panel']);
  });
  it('renders magazine pages with captions over the photo', async () => {
    const { renderBookHtml } = await import('../src');
    const j = structuredClone(SAMPLE_JOURNAL);
    j.entries = [{ ...j.entries[0], layout: 'gallery', photos: [P(3, 4, 1), P(3, 4, 2)] }];
    const html = renderBookHtml(j, t, { photoSrc: { g1: 'a.jpg', g2: 'b.jpg' } });
    expect(html).toContain('class="page gallery gl-one"');
    expect(html).toContain('<div class="gl-cap">c2</div>');
  });
});
