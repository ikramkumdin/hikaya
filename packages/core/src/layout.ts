/**
 * Pagination engine. Turns a journal + template into a list of fixed-size pages.
 * Everything is measured in millimetres. Text capacity is *estimated* from the font
 * size and an average character width per font family, with a safety margin, so the
 * same pages come out on web (browser print) and mobile (expo-print).
 */
import type { BookTemplate, FreePage, Journal, JournalEntry, PhotoRef } from './types';
import { FONTS, PAGE_SIZES, normalizeTemplate } from './templates';
import { customPages } from './free';

export const PT_TO_MM = 0.3528;
export const LINE_HEIGHT = 1.55;
export const PARA_GAP_LINES = 0.6;

const MARGINS_MM = { narrow: 12, normal: 16, wide: 21 } as const;
const CHAR_FACTOR = { serif: 0.5, sans: 0.53, hand: 0.42, mono: 0.6 } as const;
const SAFETY = 1.1; // assume characters are 10% wider than average

export interface Metrics {
  pageW: number;
  pageH: number;
  margin: number;
  contentW: number;
  contentH: number; // content height excluding footer
  bodyPt: number;
  lineMm: number;
  charMm: number;
  headingPt: number;
  headingCharMm: number;
  smallPt: number;
  footerMm: number;
}

export function metrics(t: BookTemplate): Metrics {
  const size = PAGE_SIZES[t.pageSize];
  const scale = t.pageSize === 'A4' || t.pageSize === 'Letter' ? 1.2 : 1;
  const margin = MARGINS_MM[t.margin] * scale;
  const bodyPt = round(size.baseFontPt * t.fontScale);
  const bodyKind = FONTS[t.fonts.body].kind;
  const headKind = FONTS[t.fonts.heading].kind;
  const headingPt = round(bodyPt * (headKind === 'hand' ? 2.6 : 2.0));
  const footerMm = t.showPageNumbers ? 8 : 0;
  return {
    pageW: size.width,
    pageH: size.height,
    margin,
    contentW: size.width - margin * 2,
    contentH: size.height - margin * 2 - footerMm,
    bodyPt,
    lineMm: bodyPt * PT_TO_MM * LINE_HEIGHT,
    charMm: bodyPt * PT_TO_MM * CHAR_FACTOR[bodyKind] * SAFETY,
    headingPt,
    headingCharMm: headingPt * PT_TO_MM * (t.headingCase === 'upper' ? 0.66 : CHAR_FACTOR[headKind]) * SAFETY,
    smallPt: round(bodyPt * 0.8),
    footerMm,
  };
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}

// ---------------------------------------------------------------- page model

export type PhotoArrangement = 'single' | 'row' | 'stack' | 'trio' | 'grid';

export type Block =
  | { type: 'header'; entry: JournalEntry; heightMm: number }
  | { type: 'text'; paragraphs: string[]; heightMm: number }
  | { type: 'quote'; text: string; heightMm: number }
  | { type: 'photos'; photos: PhotoRef[]; arrangement: PhotoArrangement; heightMm: number }
  | { type: 'side'; photo: PhotoRef; photoHeightMm: number; paragraphs: string[]; heightMm: number };

export type Page =
  | { kind: 'cover' }
  | { kind: 'title' }
  | { kind: 'contents'; items: { entryId: string; title: string; date?: string; page: number }[]; first: boolean }
  | {
      kind: 'entry';
      entryId: string;
      blocks: Block[];
      /** a photo filling the page, with the memory's title on it (`half`: a landscape photo over the top of the page, title below) */
      fullBleed?: { photo: PhotoRef; entry: JournalEntry; half?: boolean };
      free?: { page: FreePage; entry: JournalEntry };
      /** a magazine page: one photo edge to edge, two landscapes stacked, or one landscape over a quote panel */
      gallery?: { photos: PhotoRef[]; entry: JournalEntry; panel?: string; story?: { paragraphs: string[]; quote?: string } };
    }
  | { kind: 'blank' }
  | { kind: 'back' };

export interface Book {
  pages: Page[];
  metrics: Metrics;
  entryStartPage: Record<string, number>;
}

// ---------------------------------------------------------------- text measuring

export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
}

function cpl(m: Metrics, widthMm: number) {
  return Math.max(8, Math.floor(widthMm / m.charMm));
}

function paragraphLines(p: string, perLine: number) {
  return Math.max(1, Math.ceil(p.length / perLine));
}

export function textHeight(m: Metrics, paragraphs: string[], widthMm: number) {
  if (!paragraphs.length) return 0;
  const per = cpl(m, widthMm);
  const lines = paragraphs.reduce((s, p) => s + paragraphLines(p, per), 0);
  return (lines + PARA_GAP_LINES * (paragraphs.length - 1)) * m.lineMm;
}

/** Fill `availMm` of height with as much text as fits. Splits a paragraph at a word if needed. */
export function flowText(m: Metrics, paragraphs: string[], widthMm: number, availMm: number) {
  const per = cpl(m, widthMm);
  let linesLeft = Math.floor(availMm / m.lineMm + 0.001);
  const fitted: string[] = [];
  const rest = [...paragraphs];
  while (rest.length && linesLeft > 0) {
    const p = rest[0];
    const need = paragraphLines(p, per);
    if (need <= linesLeft) {
      fitted.push(p);
      rest.shift();
      linesLeft -= need + PARA_GAP_LINES;
      continue;
    }
    const whole = Math.floor(linesLeft + 0.001);
    if (whole >= 2) {
      const maxChars = Math.floor(whole * per * 0.97);
      const words = p.split(' ');
      let head = '';
      let i = 0;
      while (i < words.length && (head ? head.length + 1 : 0) + words[i].length <= maxChars) {
        head = head ? `${head} ${words[i]}` : words[i];
        i++;
      }
      if (i > 0 && i < words.length) {
        fitted.push(head);
        rest[0] = words.slice(i).join(' ');
      }
    }
    break;
  }
  return { fitted, rest, heightMm: textHeight(m, fitted, widthMm) };
}

export const STAMP_MM = 24;

/** The small uppercase line above a title: date · place · elevation · coordinates. */
export function metaParts(e: JournalEntry): { primary: string[]; secondary: string[] } {
  return {
    primary: [e.date ?? '', e.location ?? ''].filter(Boolean),
    secondary: [e.elevation ? `▲ ${e.elevation}` : '', e.coordinates ?? ''].filter(Boolean),
  };
}

export function hasStamp(t: BookTemplate, e: JournalEntry) {
  return t.personality === 'scrapbook' && !!(e.location || e.date);
}

export function headerHeight(m: Metrics, t: BookTemplate, e: JournalEntry) {
  const titleW = m.contentW - (hasStamp(t, e) ? STAMP_MM + 4 : 0);
  const titleLen = Math.max(1, e.title.length);
  const titlePerLine = Math.max(6, Math.floor(titleW / m.headingCharMm));
  const titleLines = Math.ceil(titleLen / titlePerLine);
  const smallLine = m.smallPt * PT_TO_MM * 1.5;
  const smallChar = m.smallPt * PT_TO_MM * 0.78; // uppercase + letter spacing
  const meta = metaParts(e);
  const metaLen = meta.primary.join(' · ').length + 12; // dates get formatted longer
  const metaLines = meta.primary.length ? Math.ceil((metaLen * smallChar) / titleW) : 0;
  const secLines = meta.secondary.length ? Math.ceil((meta.secondary.join(' · ').length * smallChar) / titleW) : 0;
  const metaMm = metaLines || secLines ? (metaLines + secLines) * smallLine + 2 : 0;
  const kickerMm = t.chapterNumbers ? smallLine + 1.5 : 0;
  const titleMm = titleLines * m.headingPt * PT_TO_MM * 1.15 + 2;
  const dividerMm = t.divider === 'none' ? 2 : 7;
  const h = kickerMm + metaMm + titleMm + dividerMm + 3;
  return hasStamp(t, e) ? Math.max(h, STAMP_MM + 4) : h;
}

export function captionHeight(m: Metrics, photos: PhotoRef[]) {
  return photos.some((p) => p.caption?.trim()) ? m.smallPt * PT_TO_MM * 1.4 * 2 + 1.5 : 0;
}

function quoteHeight(m: Metrics, text: string) {
  const per = Math.max(8, Math.floor((m.contentW * 0.85) / (m.charMm * 1.35)));
  const lines = Math.ceil(text.length / per);
  return lines * m.lineMm * 1.35 + 14;
}

/** Height of a photo kept at its own shape inside `maxW` x `maxH`. */
export function fitPhoto(p: PhotoRef, maxW: number, maxH: number) {
  const aspect = p.width > 0 && p.height > 0 ? p.width / p.height : 1.5;
  let w = maxW;
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  return { w, h };
}

// ---------------------------------------------------------------- pagination

const GAP = 5; // mm between blocks

export function paginate(journal: Journal, template: BookTemplate): Book {
  const t = normalizeTemplate(template);
  const m = metrics(t);
  const front: Page[] = [{ kind: 'cover' }, { kind: 'title' }];

  const entryPages: { entryId: string; pages: Page[] }[] = journal.entries.map((e) => ({
    entryId: e.id,
    pages: paginateEntry(e, t, m),
  }));

  // contents: how many pages are needed?
  const rowMm = m.lineMm * 1.9;
  const firstCap = Math.max(1, Math.floor((m.contentH - m.headingPt * PT_TO_MM * 2 - 14) / rowMm));
  const nextCap = Math.max(1, Math.floor(m.contentH / rowMm));
  let contentsPages = 0;
  if (t.showContents && journal.entries.length) {
    contentsPages = 1;
    let left = journal.entries.length - firstCap;
    while (left > 0) {
      contentsPages++;
      left -= nextCap;
    }
  }

  const entryStartPage: Record<string, number> = {};
  let pageNo = front.length + contentsPages + 1;
  for (const ep of entryPages) {
    entryStartPage[ep.entryId] = pageNo;
    pageNo += ep.pages.length;
  }

  const contents: Page[] = [];
  if (contentsPages) {
    const items = journal.entries.map((e) => ({ entryId: e.id, title: e.title || 'Untitled', date: e.date, page: entryStartPage[e.id] }));
    contents.push({ kind: 'contents', items: items.slice(0, firstCap), first: true });
    for (let i = firstCap; i < items.length; i += nextCap) {
      contents.push({ kind: 'contents', items: items.slice(i, i + nextCap), first: false });
    }
  }

  const pages: Page[] = [...front, ...contents, ...entryPages.flatMap((e) => e.pages)];
  // printed books need an even number of pages: pad before the back cover
  if ((pages.length + 1) % 2 !== 0) pages.push({ kind: 'blank' });
  pages.push({ kind: 'back' });
  return { pages, metrics: m, entryStartPage };
}

const isLandscape = (p: PhotoRef) => p.width / (p.height || 1) > 1.08;

/**
 * Magazine pages for the photos after the opening one. A portrait photo gets a whole page; landscape
 * photos are stacked two to a page (much less cropping than stretching one over a tall page). A
 * landscape left on its own shares its page with a quote panel holding its caption.
 */
export function galleryPages(e: JournalEntry, photos: PhotoRef[]): Page[] {
  const rest = [...photos];
  const out: Page[] = [];
  while (rest.length) {
    const p = rest.shift()!;
    if (!isLandscape(p)) {
      out.push({ kind: 'entry', entryId: e.id, blocks: [], gallery: { photos: [p], entry: e } });
      continue;
    }
    // pair it with the next landscape, looking a few photos ahead so pairs are not missed
    const j = rest.slice(0, 3).findIndex(isLandscape);
    if (j >= 0) {
      const [q] = rest.splice(j, 1);
      out.push({ kind: 'entry', entryId: e.id, blocks: [], gallery: { photos: [p, q], entry: e } });
    } else {
      out.push({ kind: 'entry', entryId: e.id, blocks: [], gallery: { photos: [p], entry: e, panel: p.caption?.trim() || e.title } });
    }
  }
  return out;
}

function paginateEntry(e: JournalEntry, t: BookTemplate, m: Metrics): Page[] {
  if (e.layout === 'custom') return customPages(e, m).map((page) => ({ kind: 'entry', entryId: e.id, blocks: [], free: { page, entry: e } }));
  const pages: Page[] = [];
  let paragraphs = splitParagraphs(e.text);
  let photos = [...e.photos];
  let current: { blocks: Block[]; used: number } | null = null;

  const newPage = () => {
    current = { blocks: [], used: 0 };
    pages.push({ kind: 'entry', entryId: e.id, blocks: current.blocks });
    return current;
  };
  const free = () => (current ? m.contentH - current.used - (current.blocks.length ? GAP : 0) : 0);
  const push = (b: Block) => {
    const page = current ?? newPage();
    page.used += (page.blocks.length ? GAP : 0) + b.heightMm;
    page.blocks.push(b);
  };

  const layout = photos.length ? e.layout : e.layout === 'full-bleed' || e.layout === 'side-by-side' || e.layout === 'gallery' ? 'hero' : e.layout;

  // 1. opening page
  if (layout === 'full-bleed') {
    const photo = photos.shift()!;
    pages.push({ kind: 'entry', entryId: e.id, blocks: [], fullBleed: { photo, entry: e } });
  } else if (layout === 'gallery') {
    // open on the first portrait photo if there is one, so the title page is never a badly cropped landscape
    const i = Math.max(0, photos.findIndex((p) => !isLandscape(p)));
    const [photo] = photos.splice(i, 1);
    pages.push({ kind: 'entry', entryId: e.id, blocks: [], fullBleed: { photo, entry: e, half: isLandscape(photo) } });
    // a short story shares its page with a landscape photo across the top, the way a magazine would set it
    const land = photos.findIndex(isLandscape);
    const quote = e.highlight?.trim();
    const area = m.pageH * 0.5 - m.margin * 1.2 - m.footerMm - (quote ? quoteHeight(m, quote) : 0);
    const flow = flowText(m, paragraphs, m.contentW, area);
    if (land >= 0 && paragraphs.length && !flow.rest.length) {
      const [photo] = photos.splice(land, 1);
      pages.push({ kind: 'entry', entryId: e.id, blocks: [], gallery: { photos: [photo], entry: e, story: { paragraphs, quote } } });
      pages.push(...galleryPages(e, photos));
      return pages;
    }
  } else {
    newPage();
    push({ type: 'header', entry: e, heightMm: headerHeight(m, t, e) });
    if (layout === 'hero' && photos.length) {
      const photo = photos.shift()!;
      const cap = captionHeight(m, [photo]);
      const { h } = fitPhoto(photo, m.contentW, Math.min(m.contentH * 0.5, free() - GAP - cap - m.lineMm * 3));
      push({ type: 'photos', photos: [photo], arrangement: 'single', heightMm: Math.max(30, h) + cap });
    } else if (layout === 'side-by-side' && photos.length) {
      const photo = photos.shift()!;
      const avail = free() - GAP;
      const photoW = m.contentW * 0.46;
      const cap = captionHeight(m, [photo]);
      const { h } = fitPhoto(photo, photoW, avail - cap);
      const textW = m.contentW - photoW - 6;
      const flow = flowText(m, paragraphs, textW, avail);
      paragraphs = flow.rest;
      push({ type: 'side', photo, photoHeightMm: h, paragraphs: flow.fitted, heightMm: Math.max(h + cap, flow.heightMm) });
    }
  }

  // 2. the story text, page after page
  while (paragraphs.length) {
    if (!current || free() < m.lineMm * 2) newPage();
    const flow = flowText(m, paragraphs, m.contentW, free());
    if (!flow.fitted.length) {
      if (current!.blocks.length === 0) {
        // a single "word" longer than a page: hard cut so we never loop forever
        const per = cpl(m, m.contentW) * Math.floor(m.contentH / m.lineMm);
        flow.fitted.push(paragraphs[0].slice(0, per));
        paragraphs[0] = paragraphs[0].slice(per);
        if (!paragraphs[0]) paragraphs.shift();
        push({ type: 'text', paragraphs: flow.fitted, heightMm: m.contentH });
        continue;
      }
      newPage();
      continue;
    }
    paragraphs = flow.rest;
    push({ type: 'text', paragraphs: flow.fitted, heightMm: flow.heightMm });
  }

  // 3. pull quote
  if (e.highlight?.trim()) {
    const qh = quoteHeight(m, e.highlight.trim());
    if (!current || free() < qh) newPage();
    push({ type: 'quote', text: e.highlight.trim(), heightMm: qh });
  }

  // 4. remaining photos
  if (layout === 'gallery') {
    pages.push(...galleryPages(e, photos));
    return pages;
  }
  const arrange = (take: PhotoRef[]): PhotoArrangement =>
    take.length === 1 ? 'single' : take.length === 2 ? (bothPortrait(take) ? 'row' : 'stack') : take.length === 3 ? 'trio' : 'grid';
  if (layout === 'grid') {
    // a photo grid: up to four photos per block, side by side (2 = a pair, 3 = one big + two, 4 = 2×2)
    while (photos.length) {
      if (!current || free() < m.contentH * 0.45) newPage();
      const take = photos.splice(0, 4);
      const arrangement: PhotoArrangement = take.length === 1 ? 'single' : take.length === 2 ? 'row' : take.length === 3 ? 'trio' : 'grid';
      push({ type: 'photos', photos: take, arrangement, heightMm: free() });
    }
  } else if (layout === 'text-first') {
    // story first, then each photo shown big, one under the story and the rest one or two per page
    if (photos.length && current && free() >= m.contentH * 0.3) {
      push({ type: 'photos', photos: photos.splice(0, 1), arrangement: 'single', heightMm: Math.min(free(), m.contentH * 0.6) });
    }
    while (photos.length) {
      const take = photos.splice(0, 2);
      newPage();
      push({ type: 'photos', photos: take, arrangement: take.length === 1 ? 'single' : 'stack', heightMm: m.contentH });
    }
  } else {
    if (photos.length && current && free() >= m.contentH * 0.38) {
      const take = photos.splice(0, Math.min(2, photos.length));
      // captions are drawn inside the block height
      const h = Math.min(free(), m.contentH * 0.55);
      push({ type: 'photos', photos: take, arrangement: take.length === 1 ? 'single' : 'row', heightMm: h });
    }
    while (photos.length) {
      const take = photos.splice(0, 4);
      newPage();
      push({ type: 'photos', photos: take, arrangement: arrange(take), heightMm: m.contentH });
    }
  }

  if (!pages.length) newPage();
  return pages;
}

function bothPortrait(p: PhotoRef[]) {
  return p.every((x) => x.height > x.width);
}
