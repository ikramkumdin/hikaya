import type { BookTemplate, Journal, JournalEntry, PhotoRef } from './types';
import { ETHIOPIC_PAIR, FONTS, normalizeTemplate } from './templates';
import {
  paginate, fitPhoto, captionHeight, hasStamp, metaParts, PT_TO_MM, LINE_HEIGHT, STAMP_MM,
  type Block, type Book, type Metrics, type Page, type PhotoArrangement,
} from './layout';
import { GHOST_MARK, GHOST_REF } from './preview';
import { boxCss, cssText, freePhoto, freePhotoCss, freeText, freeTextCss } from './free';
import type { FreePage } from './types';

export const APP_NAME = 'Hikaya';

export interface RenderOptions {
  /** photo id → URL or data URL the HTML can load */
  photoSrc: Record<string, string>;
  /** 'screen' adds a desk background, page shadows and auto-zoom for previews */
  mode?: 'print' | 'screen';
  /** load Google Fonts (needs internet). Default true. */
  webFonts?: boolean;
  /** show only the first N pages (thumbnails) */
  maxPages?: number;
}

export function renderBookHtml(journal: Journal, t: BookTemplate, opts: RenderOptions): string {
  const tpl = normalizeTemplate(t);
  return renderPaginatedBook(journal, tpl, paginate(journal, tpl), opts);
}

/** The pieces of a book: <head> content (fonts + CSS) and one HTML string per page. */
export function renderParts(journal: Journal, t: BookTemplate, book: Book, opts: Pick<RenderOptions, 'photoSrc' | 'webFonts'>) {
  const tpl = normalizeTemplate(t);
  const m = book.metrics;
  const ethiopic = hasEthiopic(journal);
  const ctx: Ctx = { journal, t: tpl, m, src: (p) => opts.photoSrc[p.id] ?? '', ethiopic };
  const pages = book.pages.map((p, i) => renderPage(ctx, p, i + 1));
  const head = `${opts.webFonts === false ? '' : googleFontsLink(tpl, ethiopic)}<style>${css(tpl, m, ethiopic)}</style>`;
  return { head, pages, metrics: m, template: tpl };
}

export function renderPaginatedBook(journal: Journal, t: BookTemplate, book: Book, opts: RenderOptions): string {
  const { head, pages, metrics: m } = renderParts(journal, t, book, opts);
  const shown = opts.maxPages ? pages.slice(0, opts.maxPages) : pages;
  const screen = opts.mode === 'screen';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(journal.title || APP_NAME)}</title>
${head}${screen ? `<style>${SCREEN_CSS}</style>` : ''}
</head><body class="${screen ? 'screen' : 'print'}">
${shown.join('\n')}
${screen ? screenScript(m) : ''}
</body></html>`;
}

// ---------------------------------------------------------------- helpers

interface Ctx {
  journal: Journal;
  t: BookTemplate;
  m: Metrics;
  src: (p: PhotoRef) => string;
  ethiopic: boolean;
}

export function esc(s: string | undefined | null): string {
  return (s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function formatDate(iso?: string, short = false): string {
  if (!iso) return '';
  const [y, mo, d] = iso.split('-').map(Number);
  if (!y || !mo || mo < 1 || mo > 12) return iso;
  const month = short ? MONTHS[mo - 1].slice(0, 3) : MONTHS[mo - 1];
  return d ? `${d} ${month} ${y}` : `${month} ${y}`;
}

export function formatRange(a?: string, b?: string): string {
  const valid = (x?: string) => !!x && /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(x);
  if (valid(a) && valid(b) && a !== b) {
    const [y1, m1, d1] = a!.split('-').map(Number);
    const [y2, m2, d2] = b!.split('-').map(Number);
    if (y1 === y2 && m1 === m2) return `${d1} – ${d2} ${MONTHS[m2 - 1]} ${y2}`;
    if (y1 === y2) return `${d1} ${MONTHS[m1 - 1].slice(0, 3)} – ${d2} ${MONTHS[m2 - 1].slice(0, 3)} ${y2}`;
    return `${formatDate(a, true)} – ${formatDate(b, true)}`;
  }
  return formatDate(a || b);
}

/** "December 2026" from the journal's dates, for magazine issue lines. */
function issueMonth(j: Journal) {
  const d = j.startDate || j.endDate || j.entries.find((e) => e.date)?.date;
  if (!d) return '';
  const [y, mo] = d.split('-').map(Number);
  return mo >= 1 && mo <= 12 ? `${MONTHS[mo - 1]} ${y}` : '';
}

const ETHIOPIC = /[\u1200-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]/;

/** Amharic / Tigrinya text gets a matching Ethiopic font (serif with serif, sans with sans). */
export function hasEthiopic(j: Journal): boolean {
  const all = [j.title, j.subtitle, j.destination, j.author, j.dedication, ...j.entries.flatMap((e) => [e.title, e.text, e.location, e.highlight, ...e.photos.map((p) => p.caption), ...(e.pages ?? []).flatMap((pg) => pg.items.map((i) => i.text))])];
  return all.some((s) => !!s && ETHIOPIC.test(s));
}

function stack(font: BookTemplate['fonts']['heading'], ethiopic: boolean) {
  const f = FONTS[font];
  return ethiopic ? f.css.replace(/, (serif|sans-serif|cursive|monospace)$/, `, '${ETHIOPIC_PAIR[f.kind].family}', $1`) : f.css;
}

/** The Google Fonts stylesheet for a template (the web page editor loads it too). */
export function googleFontsHref(t: BookTemplate, ethiopic = false): string {
  const fams = new Set([FONTS[t.fonts.heading].google, FONTS[t.fonts.body].google].filter(Boolean) as string[]);
  if (ethiopic) {
    fams.add(ETHIOPIC_PAIR[FONTS[t.fonts.heading].kind].google);
    fams.add(ETHIOPIC_PAIR[FONTS[t.fonts.body].kind].google);
  }
  return fams.size ? `https://fonts.googleapis.com/css2?${[...fams].map((f) => `family=${f}`).join('&')}&display=block` : '';
}

function googleFontsLink(t: BookTemplate, ethiopic = false) {
  const fams = new Set([FONTS[t.fonts.heading].google, FONTS[t.fonts.body].google].filter(Boolean) as string[]);
  if (ethiopic) {
    fams.add(ETHIOPIC_PAIR[FONTS[t.fonts.heading].kind].google);
    fams.add(ETHIOPIC_PAIR[FONTS[t.fonts.body].kind].google);
  }
  if (!fams.size) return '';
  return `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?${[...fams].map((f) => `family=${f}`).join('&')}&display=block" rel="stylesheet">`;
}

const mm = (n: number) => `${Math.round(n * 100) / 100}mm`;
const pad2 = (n: number) => String(n).padStart(2, '0');
const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------- motifs (data URLs, used from CSS)

/** Contour lines like a topographic map. Deterministic, so every render is identical. */
export function topoSvg(color: string, w = 600, h = 800): string {
  const centers = [
    [0.28, 0.3, 0],
    [0.78, 0.72, 2.1],
    [0.9, 0.12, 4.3],
  ];
  let d = '';
  for (const [cx, cy, seed] of centers) {
    for (let r = 18; r < 520; r += 21) {
      let path = '';
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const rr = r * (1 + 0.16 * Math.sin(3 * a + seed + r * 0.012) + 0.07 * Math.sin(5 * a + seed * 2 + r * 0.02));
        const x = cx * w + rr * Math.cos(a);
        const y = cy * h + rr * Math.sin(a) * 0.82;
        path += `${i ? 'L' : 'M'}${x.toFixed(0)} ${y.toFixed(0)}`;
      }
      d += path + 'Z';
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><path d="${d}" fill="none" stroke="${color}" stroke-width="1"/></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}

const PAPER = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .36 0 0 0 0 .27 0 0 0 0 .17 0 0 0 .11 0"/></filter><rect width="240" height="240" filter="url(#n)"/></svg>`,
)}")`;

function routeDivider(color: string) {
  return `<svg class="route" viewBox="0 0 120 10" width="38mm" height="3.2mm" aria-hidden="true"><circle cx="4" cy="5" r="3" fill="none" stroke="${color}" stroke-width="1.3"/><path d="M9 5 H104" stroke="${color}" stroke-width="1.3" stroke-dasharray="4 4"/><path d="M106 9 L112 1 L118 9 Z" fill="${color}"/></svg>`;
}

// ---------------------------------------------------------------- pages

function renderPage(ctx: Ctx, page: Page, n: number): string {
  switch (page.kind) {
    case 'cover':
      return coverPage(ctx);
    case 'title':
      return titlePage(ctx);
    case 'contents':
      return pageShell(ctx, 'contents', n, contentsBody(ctx, page));
    case 'entry':
      if (page.fullBleed) return page.fullBleed.half ? halfBleedPage(ctx, page.fullBleed.photo, page.fullBleed.entry) : fullBleedPage(ctx, page.fullBleed.photo, page.fullBleed.entry);
      if (page.gallery) return galleryPage(ctx, page.gallery.photos, page.gallery.entry, page.gallery.panel, page.gallery.story, n);
      if (page.free) return freePage(ctx, page.free.page, page.free.entry, n);
      return pageShell(ctx, 'entry', n, page.blocks.map((b, i) => renderBlock(ctx, b, page.blocks[i - 1])).join(''));
    case 'blank':
      return `<section class="page blank"></section>`;
    case 'back':
      return backPage(ctx);
  }
}

function pageShell(ctx: Ctx, cls: string, n: number, inner: string) {
  const folio = ctx.t.showPageNumbers ? `<div class="folio">${ctx.t.personality === 'editorial' ? `<span>${esc(ctx.journal.title)}</span>` : ''}${n}</div>` : '';
  return `<section class="page ${cls}"><div class="content">${inner}</div>${folio}</section>`;
}

function img(ctx: Ctx, p: PhotoRef, cls = '') {
  if (p.ref.startsWith(GHOST_REF)) return `<div class="${cls} missing ghost"><span>Add a photo<small>won't print</small></span></div>`;
  const s = ctx.src(p);
  return s ? `<img class="${cls}" src="${esc(s)}" alt="${esc(p.caption)}" decoding="async">` : `<div class="${cls} missing"></div>`;
}

function coverPhoto(j: Journal) {
  return j.coverPhoto ?? j.entries.find((e) => e.photos.length)?.photos[0];
}

function coverPage(ctx: Ctx) {
  const { journal: j, t, m } = ctx;
  const photo = coverPhoto(j);
  const style = photo ? t.coverStyle : 'typographic';
  const dates = formatRange(j.startDate, j.endDate);
  const title = esc(j.title || 'My Travel Journal');
  const sub = j.subtitle ? `<div class="cover-sub">${esc(j.subtitle)}</div>` : '';
  const dest = j.destination ? `<div class="cover-dest">${esc(j.destination)}</div>` : '';
  const datesHtml = dates ? `<div class="cover-dates">${esc(dates)}</div>` : '';
  const author = j.author ? `<div class="cover-author">${esc(j.author)}</div>` : '';
  const words = `${dest}<h1 class="cover-title">${title}</h1>${sub}${datesHtml}`;
  const topo = t.personality === 'expedition' ? '<div class="topo-layer"></div>' : '';
  const paper = t.texture ? '<div class="paper-layer"></div>' : '';
  const firstCoords = j.entries.find((e) => e.coordinates)?.coordinates;
  const expedition =
    t.personality === 'expedition'
      ? `<div class="exp-label"><span>Expedition journal</span>${firstCoords ? `<span>${esc(firstCoords)}</span>` : ''}</div>`
      : '';

  switch (style) {
    case 'masthead': {
      // one line when it fits at a magazine size; otherwise wrap onto two or three balanced lines
      const len = Math.max(4, (j.title || 'My Travel Journal').length);
      const perLine = (lines: number) => (m.pageW - m.margin * 2) / (Math.ceil(len / lines) * 0.5 * PT_TO_MM);
      const min = m.headingPt * 1.6;
      const lines = perLine(1) >= min ? 1 : perLine(2) >= min ? 2 : 3;
      const size = round1(Math.min(m.headingPt * 3.4, Math.max(m.headingPt * 1.25, perLine(lines))));
      const issue = [j.destination || 'Travel journal', issueMonth(j)].filter(Boolean).map(esc);
      return `<section class="page cover cover-mast">${img(ctx, photo!, 'bleed')}<div class="mast-shade"></div>
        <div class="mast-top"><h1 class="mast-title" style="font-size:${size}pt">${title}</h1>
          <div class="mast-issue">${issue.map((x) => `<span>${x}</span>`).join('')}</div></div>
        <div class="mast-bottom">${j.subtitle ? `<div class="mast-sub">${esc(j.subtitle)}</div>` : ''}${datesHtml}${author}</div></section>`;
    }
    case 'gallery':
      return `<section class="page cover cover-gallery"><div class="gallery-photo">${img(ctx, photo!)}</div>
        <div class="gallery-words"><h1 class="cover-title">${title}</h1>${sub}<div class="gallery-meta">${[j.destination, dates].filter(Boolean).map(esc).join('  ·  ')}</div></div></section>`;
    case 'full-photo':
      return `<section class="page cover cover-full">${img(ctx, photo!, 'bleed')}<div class="cover-shade"></div>${topo}${expedition}<div class="cover-words">${words}${author}</div></section>`;
    case 'split':
      return `<section class="page cover cover-split"><div class="split-photo">${img(ctx, photo!, 'bleed')}</div><div class="split-band">${words}${author}</div></section>`;
    case 'framed':
      return `<section class="page cover cover-framed">${paper}<div class="framed-top">${words}</div><div class="framed-photo ${t.personality === 'scrapbook' ? 'ph-tape style-tilt-0' : ''}">${img(ctx, photo!)}</div>${author}</section>`;
    default:
      return `<section class="page cover cover-type">${topo}${paper}${expedition}<div class="type-inner"><div class="type-rule"></div>${words}${author}</div></section>`;
  }
}

function titlePage(ctx: Ctx) {
  const j = ctx.journal;
  const dates = formatRange(j.startDate, j.endDate);
  return `<section class="page title-page">${ctx.t.texture ? '<div class="paper-layer"></div>' : ''}<div class="content center-col">
    ${j.destination ? `<div class="tp-meta">${esc(j.destination)}</div>` : ''}
    <div class="tp-title">${esc(j.title || 'My Travel Journal')}</div>
    ${j.subtitle ? `<div class="tp-sub">${esc(j.subtitle)}</div>` : ''}
    ${divider(ctx)}
    ${dates ? `<div class="tp-meta">${esc(dates)}</div>` : ''}
    ${j.author ? `<div class="tp-meta">by ${esc(j.author)}</div>` : ''}
    ${j.dedication ? `<div class="tp-dedication">${esc(j.dedication)}</div>` : ''}
  </div></section>`;
}

function contentsBody(ctx: Ctx, page: Extract<Page, { kind: 'contents' }>) {
  const idx = (id: string) => ctx.journal.entries.findIndex((e) => e.id === id) + 1;
  const rows = page.items
    .map(
      (it) => `<div class="toc-row">${ctx.t.chapterNumbers ? `<span class="toc-num">${pad2(idx(it.entryId))}</span>` : ''}<span class="toc-title">${esc(it.title)}${it.date ? ` <span class="toc-date">${esc(formatDate(it.date, true))}</span>` : ''}</span><span class="toc-dots"></span><span class="toc-page">${it.page}</span></div>`,
    )
    .join('');
  return `${ctx.t.personality === 'expedition' ? '<div class="topo-layer faint"></div>' : ''}${page.first ? `<h2 class="toc-head">Contents</h2>${divider(ctx)}` : ''}<div class="toc">${rows}</div>`;
}

function divider(ctx: Ctx) {
  switch (ctx.t.divider) {
    case 'line':
      return `<div class="divider line"></div>`;
    case 'hairline':
      return `<div class="divider hairline"></div>`;
    case 'ornament':
      return `<div class="divider orn">❦</div>`;
    case 'dots':
      return `<div class="divider dots">• • •</div>`;
    case 'route':
      return `<div class="divider">${routeDivider(ctx.t.colors.accent)}</div>`;
    default:
      return '';
  }
}

function kicker(ctx: Ctx, e: JournalEntry) {
  if (!ctx.t.chapterNumbers) return '';
  const n = pad2(ctx.journal.entries.findIndex((x) => x.id === e.id) + 1);
  const label = ctx.t.personality === 'editorial' ? `N° ${n}` : ctx.t.personality === 'expedition' ? `Stage ${n}` : `Chapter ${n}`;
  return `<div class="kicker">${label}</div>`;
}

function meta(e: JournalEntry) {
  const { primary, secondary } = metaParts(e);
  const p = [e.date ? formatDate(e.date) : '', e.location ?? ''].filter(Boolean).map(esc);
  return (
    (primary.length ? `<div class="meta">${p.join(' <span class="sep">·</span> ')}</div>` : '') +
    (secondary.length ? `<div class="meta meta2">${secondary.map(esc).join(' <span class="sep">·</span> ')}</div>` : '')
  );
}

function stamp(e: JournalEntry) {
  const place = (e.location ?? '').split(',')[0].trim().slice(0, 16);
  return `<div class="stamp"><div class="stamp-in"><span class="stamp-place">${esc(place || 'Travel')}</span><span class="stamp-date">${esc(formatDate(e.date, true))}</span></div></div>`;
}

function fullBleedPage(ctx: Ctx, photo: PhotoRef, e: JournalEntry) {
  return `<section class="page fullbleed">${img(ctx, photo, 'bleed')}<div class="fb-shade"></div>${ctx.t.personality === 'expedition' ? '<div class="topo-layer bleed-topo"></div>' : ''}
  <div class="fb-words">${kicker(ctx, e)}${meta(e)}<h2 class="fb-title">${esc(e.title || 'Untitled')}</h2></div></section>`;
}

/** A landscape opening photo: across the top of the page, title underneath (no heavy crop). */
function halfBleedPage(ctx: Ctx, photo: PhotoRef, e: JournalEntry) {
  return `<section class="page halfbleed"><div class="hb-photo">${img(ctx, photo, 'bleed')}</div>
  <div class="hb-words">${kicker(ctx, e)}${meta(e)}<h2 class="hb-title">${esc(e.title || 'Untitled')}</h2></div></section>`;
}

/** Magazine photo pages: one photo edge to edge, two landscapes stacked, or a landscape over a quote panel. */
function galleryPage(ctx: Ctx, photos: PhotoRef[], e: JournalEntry, panel?: string, story?: { paragraphs: string[]; quote?: string }, n?: number) {
  const cap = (p: PhotoRef) => (p.caption?.trim() ? `<div class="gl-cap">${esc(p.caption.trim())}</div>` : '');
  const cell = (p: PhotoRef, cls: string, withCap = true) =>
    `<div class="gl-cell ${cls}">${img(ctx, p, 'bleed')}${withCap && p.caption?.trim() ? '<div class="gl-shade"></div>' + cap(p) : ''}</div>`;
  if (story) {
    const folio = ctx.t.showPageNumbers ? `<div class="folio">${ctx.t.personality === 'editorial' ? `<span>${esc(ctx.journal.title)}</span>` : ''}${n ?? ''}</div>` : '';
    return `<section class="page gallery gl-story">${cell(photos[0], 'gl-half')}
    <div class="gl-text"><div class="story">${paras(story.paragraphs, ctx.t.personality === 'editorial')}</div>${story.quote ? `<blockquote class="quote"><span>${esc(story.quote)}</span></blockquote>` : ''}</div>${folio}</section>`;
  }
  if (panel !== undefined) {
    return `<section class="page gallery gl-panel">${cell(photos[0], 'gl-top', false)}
    <div class="gl-quote"><div class="gl-q">${esc(panel)}</div><div class="gl-from">${esc(e.title || '')}${e.location ? ` · ${esc(e.location)}` : ''}</div></div></section>`;
  }
  if (photos.length === 2) return `<section class="page gallery gl-pair">${cell(photos[0], 'gl-a')}${cell(photos[1], 'gl-b')}</section>`;
  return `<section class="page gallery gl-one">${cell(photos[0], 'gl-full')}</section>`;
}

/** A hand-designed page: every box sits exactly where the user put it. */
function freePage(ctx: Ctx, page: FreePage, e: JournalEntry, n: number) {
  const { t, m } = ctx;
  const fonts = { heading: stack(t.fonts.heading, ctx.ethiopic), body: stack(t.fonts.body, ctx.ethiopic) };
  const frame = cssText(freePhotoCss(t));
  const items = page.items
    .map((it) => {
      if (it.kind === 'photo') {
        const p = freePhoto(it, e);
        const s = p ? ctx.src(p) : '';
        // an empty frame is only a placeholder while designing: it never prints
        if (!s) return '';
        const inner = `<img src="${esc(s)}" alt="${esc(p!.caption)}" decoding="async" style="object-fit:${it.fit ?? 'cover'}">`;
        return `<div class="free-item free-photo" style="${boxCss(it)};${frame}">${inner}</div>`;
      }
      return `<div class="free-item free-text" style="${boxCss(it)};${cssText(freeTextCss(it, t, m, fonts))}">${esc(freeText(it, e))}</div>`;
    })
    .join('');
  const folio = t.showPageNumbers ? `<div class="folio">${t.personality === 'editorial' ? `<span>${esc(ctx.journal.title)}</span>` : ''}${n}</div>` : '';
  return `<section class="page entry free">${items}${folio}</section>`;
}

function backPage(ctx: Ctx) {
  const j = ctx.journal;
  return `<section class="page back">${ctx.t.personality === 'expedition' ? '<div class="topo-layer"></div>' : ''}${ctx.t.texture ? '<div class="paper-layer"></div>' : ''}<div class="back-inner"><div class="back-title">${esc(j.title || 'My Travel Journal')}</div>
  ${j.author ? `<div class="back-author">${esc(j.author)}</div>` : ''}<div class="back-made">Made with ${APP_NAME}</div></div></section>`;
}

// ---------------------------------------------------------------- blocks

function paras(ps: string[], dropCap = false) {
  return ps
    .map((p, i) => {
      const ghost = p.startsWith(GHOST_MARK);
      const cls = [dropCap && i === 0 && !ghost ? 'dropcap' : '', ghost ? 'ghost' : ''].filter(Boolean).join(' ');
      return `<p${cls ? ` class="${cls}"` : ''}>${esc(ghost ? p.slice(GHOST_MARK.length) : p)}</p>`;
    })
    .join('');
}

function renderBlock(ctx: Ctx, b: Block, prev?: Block): string {
  const { m, t } = ctx;
  const dropCap = t.personality === 'editorial' && prev?.type === 'header';
  switch (b.type) {
    case 'header':
      return `<header class="entry-head${hasStamp(t, b.entry) ? ' with-stamp' : ''}" style="height:${mm(b.heightMm)}">${kicker(ctx, b.entry)}${meta(b.entry)}<h2 class="entry-title">${esc(b.entry.title || 'Untitled')}</h2>${divider(ctx)}${hasStamp(t, b.entry) ? stamp(b.entry) : ''}</header>`;
    case 'text':
      return `<div class="story">${paras(b.paragraphs, dropCap)}</div>`;
    case 'quote':
      if (t.personality === 'scrapbook')
        return `<blockquote class="quote postcard" style="height:${mm(b.heightMm)}"><span class="pc-label">Post card</span><span class="pc-stamp"></span><span class="pc-text">${esc(b.text)}</span></blockquote>`;
      return `<blockquote class="quote" style="min-height:${mm(b.heightMm)}"><span>${esc(b.text)}</span></blockquote>`;
    case 'side': {
      const cap = captionHeight(m, [b.photo]);
      const photoW = m.contentW * 0.46;
      const { w, h } = fitPhoto(b.photo, photoW, b.photoHeightMm);
      return `<div class="side" style="height:${mm(b.heightMm)}">
        <div class="side-photo" style="width:${mm(photoW)}">${figure(ctx, b.photo, w, h, cap, 0)}</div>
        <div class="story side-text">${paras(b.paragraphs, dropCap)}</div></div>`;
    }
    case 'photos':
      return photoBlock(ctx, b.photos, b.arrangement, b.heightMm);
  }
}

function figure(ctx: Ctx, p: PhotoRef, w: number, h: number, capMm: number, i: number, extra = '') {
  const frame = ctx.t.photoStyle;
  const tilt = frame === 'polaroid' || frame === 'tape' || ctx.t.gridStyle === 'scattered' ? ` style-tilt-${i % 3}` : '';
  return `<figure class="fig" style="width:${mm(w)};${extra}">
    <div class="ph ph-${frame}${tilt}" style="width:${mm(w)};height:${mm(h)}">${img(ctx, p)}</div>
    ${capMm ? `<figcaption style="height:${mm(capMm)}">${esc(p.caption)}</figcaption>` : ''}</figure>`;
}

function photoBlock(ctx: Ctx, photos: PhotoRef[], arr: PhotoArrangement, H: number) {
  const W = ctx.m.contentW;
  const g = 4;
  const cap = captionHeight(ctx.m, photos);
  const style = ctx.t.gridStyle;
  const asym = style === 'asymmetric';
  const scatter = style === 'scattered';
  // scattered: shrink a little and nudge each photo so they overlap like a real scrapbook page
  const k = scatter ? 0.9 : 1;
  const nudge = (i: number) => (scatter ? `transform:translate(${[2, -3, 3, -2][i % 4]}mm,${[1.5, -1, -2, 2][i % 4]}mm)` : '');
  const cells: string[] = [];
  let cls: string = arr;

  if (arr === 'single') {
    const { w, h } = fitPhoto(photos[0], W, H - cap);
    cells.push(figure(ctx, photos[0], w * k, h * k, cap, 0));
  } else if (arr === 'row') {
    const ws = asym ? [(W - g) * 0.62, (W - g) * 0.38] : [(W - g) / 2, (W - g) / 2];
    const hs = asym ? [H - cap, (H - cap) * 0.72] : [H - cap, H - cap];
    photos.forEach((p, i) => cells.push(figure(ctx, p, ws[i] * k, hs[i] * k, cap, i, `${asym && i === 1 ? 'align-self:flex-end;' : ''}${nudge(i)}`)));
  } else if (arr === 'stack') {
    const ch = (H - g) / 2 - cap;
    photos.forEach((p, i) => {
      const { w, h } = fitPhoto(p, asym ? W * 0.86 : W, ch);
      cells.push(figure(ctx, p, w * k, h * k, cap, i, `${asym ? `align-self:${i % 2 ? 'flex-end' : 'flex-start'};` : ''}${nudge(i)}`));
    });
  } else if (arr === 'trio') {
    if (asym) {
      cls = 'trio-asym';
      const bigW = (W - g) * 0.6;
      const smallW = W - g - bigW;
      cells.push(figure(ctx, photos[0], bigW, H - cap, cap, 0));
      cells.push(`<div class="col">${figure(ctx, photos[1], smallW, (H - g) / 2 - cap, cap, 1)}${figure(ctx, photos[2], smallW, (H - g) / 2 - cap, cap, 2)}</div>`);
    } else {
      const topH = (H - g) * 0.58 - cap;
      const botH = (H - g) * 0.42 - cap;
      const cw = (W - g) / 2;
      cells.push(figure(ctx, photos[0], W * k, topH * k, cap, 0, nudge(0)));
      cells.push(`<div class="pair">${figure(ctx, photos[1], cw * k, botH * k, cap, 1, nudge(1))}${figure(ctx, photos[2], cw * k, botH * k, cap, 2, nudge(2))}</div>`);
    }
  } else {
    cls = 'grid';
    const ch = (H - g) / 2 - cap;
    const wide = (W - g) * 0.62;
    const narrow = W - g - wide;
    const widths = asym ? [wide, narrow, narrow, wide] : Array(4).fill((W - g) / 2);
    photos.forEach((p, i) => cells.push(figure(ctx, p, widths[i] * k, ch * k, cap, i, nudge(i))));
  }
  return `<div class="photos photos-${cls}${asym ? ' asym' : ''}" style="height:${mm(H)}">${cells.join('')}</div>`;
}

// ---------------------------------------------------------------- styles

function css(t: BookTemplate, m: Metrics, ethiopic: boolean) {
  const c = t.colors;
  const head = stack(t.fonts.heading, ethiopic);
  const body = stack(t.fonts.body, ethiopic);
  const hand = FONTS[t.fonts.heading].kind === 'hand';
  const upper = t.headingCase === 'upper';
  const center = t.align === 'center';
  const W = mm(m.pageW);
  const H = mm(m.pageH);
  const P = t.personality;
  const thin = t.weights.heading <= 300;
  return `
@page { size: ${W} ${H}; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; }
body { font-family: ${body}; font-weight: ${t.weights.body}; color: ${c.text}; }
.page { position: relative; width: ${W}; height: ${H}; overflow: hidden; background-color: ${c.page}; page-break-after: always; break-after: page; }
.page:last-child { page-break-after: auto; break-after: auto; }
${t.texture ? `.page { background-image: ${PAPER}, radial-gradient(ellipse at center, rgba(255,255,255,.35), rgba(120,90,50,.10)); background-size: 240px 240px, 100% 100%; }` : ''}
.paper-layer { position: absolute; inset: 0; background-image: ${PAPER}; background-size: 240px 240px; pointer-events: none; }
.content { position: absolute; left: ${mm(m.margin)}; top: ${mm(m.margin)}; width: ${mm(m.contentW)}; height: ${mm(m.contentH)}; display: flex; flex-direction: column; gap: 5mm; }
.folio { position: absolute; left: ${mm(m.margin)}; right: ${mm(m.margin)}; bottom: ${mm(m.margin * 0.55)}; text-align: ${P === 'editorial' ? 'right' : 'center'}; font-size: ${round1(m.smallPt * 0.9)}pt; color: ${c.muted}; letter-spacing: .12em; font-family: ${body}; }
.folio span { float: left; text-transform: uppercase; letter-spacing: .22em; font-size: ${round1(m.smallPt * 0.8)}pt; }
img { display: block; }
.missing { background: repeating-linear-gradient(45deg, ${c.muted}22, ${c.muted}22 4mm, transparent 4mm, transparent 8mm); width: 100%; height: 100%; }
/* layout preview placeholders (screen only) */
.missing.ghost small { display: block; margin-top: 1.2mm; font-size: .8em; letter-spacing: .08em; text-transform: none; opacity: .8; }
.missing.ghost span { text-align: center; }
.missing.ghost { display: flex; align-items: center; justify-content: center; background: ${c.muted}14; outline: .35mm dashed ${c.muted}99; outline-offset: -.35mm; color: ${c.muted}; font-family: ${body}; font-size: ${m.smallPt}pt; letter-spacing: .2em; text-transform: uppercase; }
.fullbleed .missing.ghost { background: ${c.muted}30; }
p.ghost { color: ${c.muted}; opacity: .75; font-style: italic; }
.free-item { position: absolute; box-sizing: border-box; margin: 0; }
.free-photo img, .free-photo .missing { width: 100%; height: 100%; display: block; }
img.bleed, .bleed.missing { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
/* ---- magazine pages (Full-page photos layout) */
.page.gallery, .page.halfbleed { padding: 0; }
.gl-cell { position: absolute; left: 0; right: 0; overflow: hidden; }
.gl-full { top: 0; bottom: 0; }
.gl-a { top: 0; height: calc(50% - .6mm); }
.gl-b { bottom: 0; height: calc(50% - .6mm); }
.gl-top { top: 0; height: 56%; }
.gl-half { top: 0; height: 50%; }
.gl-text { position: absolute; left: ${mm(m.margin)}; right: ${mm(m.margin)}; top: calc(50% + ${mm(m.margin * 0.6)}); bottom: ${mm(m.footerMm + m.margin * 0.6)}; display: flex; flex-direction: column; justify-content: center; gap: 4mm; }
.gl-text .quote { margin: 0; }
.gl-shade { position: absolute; left: 0; right: 0; bottom: 0; height: 36%; background: linear-gradient(to top, rgba(0,0,0,.68), rgba(0,0,0,.25) 45%, rgba(0,0,0,0)); }
.gl-cap { position: absolute; left: ${mm(m.margin)}; right: ${mm(m.margin)}; bottom: ${mm(m.margin * 0.7)}; color: #fff; font-family: ${stack(t.fonts.body, ethiopic)}; font-size: ${round1(m.smallPt * 1.15)}pt; letter-spacing: .04em; font-weight: 500; text-shadow: 0 0 .5mm rgba(0,0,0,.7), 0 0 1.6mm rgba(0,0,0,.55); }
.gl-quote { position: absolute; left: ${mm(m.margin * 1.2)}; right: ${mm(m.margin * 1.2)}; top: 56%; bottom: 0; display: flex; flex-direction: column; justify-content: center; gap: 4mm; }
.gl-q { font-family: ${stack(t.fonts.heading, ethiopic)}; font-style: italic; font-size: ${round1(m.headingPt * 1.05)}pt; line-height: 1.2; color: ${c.text}; }
.gl-from { font-family: ${stack(t.fonts.body, ethiopic)}; font-size: ${round1(m.smallPt)}pt; letter-spacing: .16em; text-transform: uppercase; color: ${c.accent}; }
.hb-photo { position: absolute; left: 0; right: 0; top: 0; height: 62%; overflow: hidden; }
.hb-words { position: absolute; left: ${mm(m.margin)}; right: ${mm(m.margin)}; top: calc(62% + ${mm(m.margin * 0.8)}); display: flex; flex-direction: column; gap: 1.5mm; }
.hb-title { font-size: ${round1(m.headingPt * 1.25)}pt; line-height: 1.05; color: ${c.text}; }
.topo-layer { position: absolute; inset: 0; background-image: ${topoSvg(c.coverText)}; background-size: cover; opacity: .22; pointer-events: none; }
.page:not(.cover):not(.back) .topo-layer { background-image: ${topoSvg(c.accent)}; opacity: .10; }
.topo-layer.faint { position: absolute; inset: -${mm(m.margin)}; }
.bleed-topo { background-image: ${topoSvg('#ffffff')} !important; opacity: .16 !important; mix-blend-mode: soft-light; }

/* headings */
h1, h2 { margin: 0; font-family: ${head}; font-weight: ${t.weights.heading}; ${upper ? `text-transform: uppercase; letter-spacing: ${thin ? '.18em' : '.06em'};` : ''} }
.entry-head { flex: none; position: relative; display: flex; flex-direction: column; justify-content: flex-end; gap: 1.6mm; ${center ? 'align-items: center; text-align: center;' : ''} }
.entry-head.with-stamp { padding-right: ${mm(STAMP_MM + 4)}; ${center ? `padding-left: ${mm(STAMP_MM + 4)};` : ''} }
.entry-title { font-size: ${m.headingPt}pt; line-height: 1.12; color: ${c.text}; }
.kicker { font-family: ${P === 'editorial' ? head : body}; font-size: ${P === 'editorial' ? round1(m.bodyPt * 1.05) : m.smallPt}pt; ${P === 'editorial' ? 'font-style: italic;' : 'text-transform: uppercase; letter-spacing: .22em; font-weight: 600;'} color: ${c.accent}; }
.meta { font-size: ${m.smallPt}pt; color: ${P === 'editorial' || P === 'photobook' ? c.muted : c.accent}; letter-spacing: .16em; text-transform: uppercase; font-family: ${body}; font-weight: ${Math.max(t.weights.body, 400)}; }
.meta2 { color: ${c.muted}; font-variant-numeric: tabular-nums; letter-spacing: .12em; }
.meta .sep { color: ${c.muted}; }
.divider { flex: none; color: ${c.accent}; }
.divider.line { width: 14mm; height: .7mm; background: ${c.accent}; margin: 1.5mm 0 0; ${center ? 'align-self: center;' : ''} }
.divider.hairline { width: ${P === 'photobook' ? '12mm' : '100%'}; height: 0; border-top: .2mm solid ${c.muted}88; margin-top: 2mm; ${center ? 'align-self: center;' : ''} }
.divider.orn { font-size: ${m.bodyPt * 1.5}pt; line-height: 1; }
.divider.dots { letter-spacing: .4em; font-size: ${m.bodyPt}pt; }
.divider .route { display: block; margin-top: 1mm; }

/* scrapbook stamp */
.stamp { position: absolute; right: 0; top: 0; width: ${mm(STAMP_MM)}; height: ${mm(STAMP_MM)}; border-radius: 50%; border: .7mm solid ${c.accent}; color: ${c.accent}; transform: rotate(-12deg); opacity: .78; display: flex; align-items: center; justify-content: center; }
.stamp-in { width: 84%; height: 84%; border-radius: 50%; border: .3mm dashed ${c.accent}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .6mm; text-align: center; }
.stamp-place { font-family: ${body}; font-weight: 700; font-size: ${round1(m.smallPt * 0.85)}pt; text-transform: uppercase; letter-spacing: .08em; line-height: 1.05; max-width: 90%; }
.stamp-date { font-family: ${body}; font-size: ${round1(m.smallPt * 0.75)}pt; letter-spacing: .06em; }

/* story */
.story { flex: none; font-size: ${m.bodyPt}pt; line-height: ${LINE_HEIGHT}; text-align: ${P === 'expedition' || P === 'scrapbook' ? 'left' : 'justify'}; hyphens: auto; -webkit-hyphens: auto; }
.story p { margin: 0 0 .9em; }
.story p:last-child { margin-bottom: 0; }
.dropcap::first-letter { float: left; font-family: ${head}; font-weight: 400; font-size: ${round1(m.bodyPt * LINE_HEIGHT * 2.55)}pt; line-height: .82; margin: .06em .08em 0 0; color: ${c.accent}; }
.quote { flex: none; margin: 0; display: flex; align-items: center; justify-content: center; text-align: center; padding: 4mm 6mm; font-family: ${head}; font-style: ${hand ? 'normal' : 'italic'}; font-weight: ${Math.min(t.weights.heading, 400)}; font-size: ${round1(m.bodyPt * 1.35)}pt; line-height: 1.35; color: ${c.accent}; border-top: .3mm solid ${c.accent}55; border-bottom: .3mm solid ${c.accent}55; }
${P === 'editorial' || P === 'photobook' ? `.quote { border: 0; color: ${c.text}; font-size: ${round1(m.bodyPt * 1.6)}pt; } .quote span { max-width: 85%; }` : ''}
.quote span::before { content: '“'; } .quote span::after { content: '”'; }
.quote.postcard { position: relative; display: block; text-align: left; padding: 5mm 30mm 5mm 7mm; background: #FFFBF2; color: ${c.text}; border: .3mm solid ${c.muted}66; box-shadow: 0 .6mm 2mm rgba(0,0,0,.15); transform: rotate(-.8deg); font-size: ${round1(m.bodyPt * 1.6)}pt; }
.quote.postcard::after { content: ''; position: absolute; right: 26mm; top: 5mm; bottom: 5mm; border-left: .3mm solid ${c.muted}55; }
.pc-label { display: block; font-family: ${body}; font-style: normal; font-size: ${round1(m.smallPt * 0.8)}pt; letter-spacing: .3em; text-transform: uppercase; color: ${c.muted}; margin-bottom: 2mm; }
.pc-stamp { position: absolute; right: 5mm; top: 4mm; width: 15mm; height: 18mm; border: .5mm dashed ${c.accent}; background: ${c.accent}18; }
.pc-text::before, .pc-text::after { content: ''; }

/* photos */
.photos { flex: none; display: flex; flex-wrap: wrap; gap: 4mm; align-content: center; justify-content: center; }
.photos-row.asym { flex-wrap: nowrap; align-items: flex-start; }
.photos-single, .photos-stack { flex-direction: column; flex-wrap: nowrap; align-items: center; }
.photos-trio { flex-direction: column; flex-wrap: nowrap; }
.photos-trio-asym { flex-wrap: nowrap; }
.pair { display: flex; gap: 4mm; }
.col { display: flex; flex-direction: column; gap: 4mm; }
.fig { margin: 0; flex: none; }
.ph { position: relative; overflow: hidden; }
.ph img, .ph .missing { width: 100%; height: 100%; object-fit: cover; }
.ph-rounded { border-radius: 2.5mm; }
.ph-polaroid { background: #fff; padding: 2.5mm 2.5mm 7mm; box-shadow: 0 .6mm 2mm rgba(0,0,0,.22); }
.ph-tape { background: #fff; padding: 2mm; box-shadow: 0 .4mm 1.5mm rgba(0,0,0,.18); overflow: visible; }
.ph-tape::before, .ph-tape::after { content: ''; position: absolute; width: 16mm; height: 5mm; background: rgba(214, 190, 140, .72); top: -2.5mm; z-index: 1; }
.ph-tape::before { left: 6mm; transform: rotate(-6deg); } .ph-tape::after { right: 6mm; transform: rotate(5deg); background: rgba(190, 160, 170, .6); }
.ph-polaroid.style-tilt-1::before { content: ''; position: absolute; width: 18mm; height: 5mm; background: rgba(214, 190, 140, .72); top: -2.5mm; left: calc(50% - 9mm); transform: rotate(3deg); z-index: 1; }
.style-tilt-0 { transform: rotate(-1.6deg); } .style-tilt-1 { transform: rotate(1.3deg); } .style-tilt-2 { transform: rotate(-.7deg); }
figcaption { font-size: ${m.smallPt}pt; line-height: 1.4; color: ${c.muted}; padding-top: 1.5mm; overflow: hidden; ${center || t.photoStyle === 'polaroid' ? 'text-align: center;' : ''} ${P === 'scrapbook' ? `font-family: ${head}; font-size: ${round1(m.bodyPt * 1.15)}pt; line-height: 1.1;` : P === 'editorial' || P === 'photobook' ? 'letter-spacing: .04em;' : 'font-style: italic;'} }
.side { flex: none; display: flex; gap: 6mm; align-items: flex-start; }
.side-photo { flex: none; }
.side-text { flex: 1; }

/* full bleed entry opener */
.fb-shade, .cover-shade { position: absolute; inset: 0; background: linear-gradient(to top, rgba(0,0,0,${P === 'photobook' ? '.55' : '.78'}) 0%, rgba(0,0,0,.28) 40%, rgba(0,0,0,0) 62%); }
.cover-shade { background: linear-gradient(to bottom, rgba(0,0,0,.4) 0%, rgba(0,0,0,0) 28%), linear-gradient(to top, rgba(0,0,0,${P === 'photobook' ? '.55' : '.78'}) 0%, rgba(0,0,0,.28) 40%, rgba(0,0,0,0) 62%); }
.fb-words { position: absolute; left: ${mm(m.margin)}; right: ${mm(m.margin)}; bottom: ${mm(m.margin * 1.2)}; color: #fff; display: flex; flex-direction: column; gap: 1.5mm; ${center ? 'text-align: center; align-items: center;' : ''} }
.fb-words .meta, .fb-words .meta .sep, .fb-words .kicker { color: #fff; opacity: .9; }
.fb-title { font-size: ${round1(m.headingPt * 1.25)}pt; line-height: 1.05; color: #fff; }

/* cover */
.cover { background-color: ${c.cover}; color: ${c.coverText}; }
.cover-title { font-size: ${round1(m.headingPt * 1.7)}pt; line-height: 1.02; color: inherit; position: relative; }
.cover-dest { font-size: ${m.smallPt}pt; letter-spacing: .28em; text-transform: uppercase; margin-bottom: 3mm; opacity: .85; }
.cover-sub { font-family: ${head}; font-style: ${hand ? 'normal' : 'italic'}; font-weight: ${Math.min(t.weights.heading, 400)}; font-size: ${round1(m.bodyPt * 1.4)}pt; margin-top: 3mm; opacity: .92; text-transform: none; letter-spacing: 0; }
.cover-dates, .cover-author { font-size: ${m.smallPt}pt; letter-spacing: .2em; text-transform: uppercase; margin-top: 4mm; opacity: .85; }
.cover-full .cover-words { position: absolute; left: ${mm(m.margin * 1.2)}; right: ${mm(m.margin * 1.2)}; bottom: ${mm(m.margin * 1.4)}; color: #fff; ${center ? 'text-align:center;' : ''} }
.exp-label { position: absolute; top: ${mm(m.margin)}; left: ${mm(m.margin * 1.2)}; right: ${mm(m.margin * 1.2)}; display: flex; justify-content: space-between; font-size: ${round1(m.smallPt * 0.85)}pt; letter-spacing: .24em; text-transform: uppercase; color: ${c.coverText}; border-top: .4mm solid ${c.coverText}; padding-top: 2mm; font-family: ${body}; font-weight: 600; z-index: 1; }
.cover-full .exp-label { color: #fff; border-color: #fff; }
.cover-split .split-photo { position: absolute; left: 0; right: 0; top: 0; height: 62%; }
.cover-split .split-band { position: absolute; left: 0; right: 0; bottom: 0; height: 38%; padding: ${mm(m.margin)} ${mm(m.margin * 1.2)}; display: flex; flex-direction: column; justify-content: center; ${center ? 'text-align:center;' : ''} }
.cover-split .split-band::before { content: ''; display: block; width: 18mm; height: 1.2mm; background: ${c.accent}; margin-bottom: 5mm; ${center ? 'margin-left:auto;margin-right:auto;' : ''} }
.cover-framed { display: flex; flex-direction: column; align-items: center; padding: ${mm(m.margin * 1.3)} ${mm(m.margin * 1.2)}; text-align: center; }
.cover-framed .framed-top { margin-bottom: 7mm; position: relative; }
.cover-framed .framed-photo { flex: 1; width: 100%; min-height: 0; background: #fff; padding: 3mm; box-shadow: 0 1mm 4mm rgba(0,0,0,.3); position: relative; }
.cover-framed .framed-photo img { width: 100%; height: 100%; object-fit: cover; }
.cover-framed .cover-author { margin-top: 6mm; position: relative; }
.cover-type { display: flex; align-items: center; }
.cover-type .type-inner { position: relative; padding: 0 ${mm(m.margin * 1.4)}; ${center ? 'text-align:center; width:100%;' : ''} }
.cover-type .type-rule { width: 22mm; height: 1.4mm; background: ${c.accent}; margin-bottom: 8mm; ${center ? 'margin-left:auto;margin-right:auto;' : ''} }
/* masthead: a luxury magazine cover */
.cover-mast { color: #fff; }
.mast-shade { position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(0,0,0,.58) 0%, rgba(0,0,0,.3) 22%, rgba(0,0,0,0) 40%, rgba(0,0,0,0) 56%, rgba(0,0,0,.62) 100%); }
/* white words over any photo, even a pale one: a soft dark halo keeps them readable */
.mast-top, .mast-bottom, .cover-words, .fb-words { text-shadow: 0 0 2.2mm rgba(0,0,0,.5), 0 .2mm .7mm rgba(0,0,0,.45); }
/* the small lines (place, issue, dates, author) are thin, so they get a tighter, darker halo and full strength */
.mast-issue, .cover-mast .cover-dates, .cover-mast .cover-author, .cover-full .cover-dates, .cover-full .cover-author, .fb-words .meta { font-weight: 600; opacity: 1; text-shadow: 0 0 .5mm rgba(0,0,0,.75), 0 0 1.6mm rgba(0,0,0,.55); }
.mast-top { position: absolute; top: ${mm(m.margin * 0.9)}; left: ${mm(m.margin)}; right: ${mm(m.margin)}; text-align: center; }
.mast-title { font-size: 40pt; line-height: .98; padding-bottom: .06em; letter-spacing: -.01em; font-weight: ${t.weights.heading}; color: #fff; overflow-wrap: break-word; text-wrap: balance; }
.mast-issue { display: flex; justify-content: space-between; gap: 4mm; margin-top: 3mm; padding: 1.6mm 0; border-top: .25mm solid rgba(255,255,255,.75); border-bottom: .25mm solid rgba(255,255,255,.75); font-size: ${round1(m.smallPt * 0.85)}pt; letter-spacing: .3em; text-transform: uppercase; font-family: ${body}; font-weight: 400; }
.mast-bottom { position: absolute; left: ${mm(m.margin)}; right: ${mm(m.margin)}; bottom: ${mm(m.margin * 1.1)}; max-width: 70%; }
.mast-sub { font-family: ${head}; font-style: italic; font-size: ${round1(m.headingPt * 1.05)}pt; line-height: 1.1; font-weight: 400; }
.cover-mast .cover-dates, .cover-mast .cover-author { margin-top: 3mm; }
/* gallery: photo-first, quiet */
.cover-gallery { background-color: ${c.cover}; color: ${c.coverText}; }
.gallery-photo { position: absolute; left: ${mm(m.margin * 1.5)}; right: ${mm(m.margin * 1.5)}; top: ${mm(m.margin * 1.4)}; bottom: 30%; }
.gallery-photo img, .gallery-photo .missing { width: 100%; height: 100%; object-fit: cover; }
.gallery-words { position: absolute; left: ${mm(m.margin)}; right: ${mm(m.margin)}; top: 70%; bottom: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.cover-gallery .cover-title { font-size: ${round1(m.headingPt * 1.2)}pt; }
.gallery-meta { margin-top: 3mm; font-size: ${round1(m.smallPt * 0.9)}pt; letter-spacing: .26em; text-transform: uppercase; color: ${c.muted}; }

/* title, contents, back */
.center-col { align-items: center; justify-content: center; text-align: center; gap: 4mm; }
.tp-title { font-family: ${head}; font-weight: ${t.weights.heading}; font-size: ${round1(m.headingPt * 1.15)}pt; line-height: 1.1; ${upper ? `text-transform: uppercase; letter-spacing: ${thin ? '.18em' : '.06em'};` : ''} }
.tp-sub { font-family: ${head}; font-style: ${hand ? 'normal' : 'italic'}; font-size: ${round1(m.bodyPt * 1.25)}pt; color: ${c.muted}; }
.tp-meta { font-size: ${m.smallPt}pt; letter-spacing: .2em; text-transform: uppercase; color: ${c.muted}; }
.tp-dedication { margin-top: 14mm; font-style: italic; font-size: ${m.bodyPt}pt; max-width: 80%; line-height: 1.5; }
.toc-head { font-size: ${m.headingPt}pt; position: relative; }
.toc { display: flex; flex-direction: column; font-size: ${m.bodyPt}pt; position: relative; }
.toc-row { display: flex; align-items: baseline; gap: 2mm; height: ${mm(m.lineMm * 1.9)}; }
.toc-num { font-family: ${head}; color: ${c.accent}; width: 8mm; flex: none; ${P === 'editorial' ? 'font-style: italic;' : 'font-weight: 600;'} }
.toc-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 78%; }
.toc-date { color: ${c.muted}; font-size: ${m.smallPt}pt; margin-left: 2mm; }
.toc-dots { flex: 1; border-bottom: .3mm dotted ${c.muted}; transform: translateY(-1mm); }
.toc-page { color: ${c.accent}; font-variant-numeric: tabular-nums; }
.page.back { background-color: ${c.cover}; color: ${c.coverText}; display: flex; align-items: flex-end; justify-content: center; }
.back-inner { position: relative; text-align: center; margin-bottom: ${mm(m.margin * 2)}; }
.back-title { font-family: ${head}; font-weight: ${t.weights.heading}; font-size: ${round1(m.bodyPt * 1.5)}pt; ${upper ? 'text-transform: uppercase; letter-spacing: .06em;' : ''} }
.back-author { font-size: ${m.smallPt}pt; margin-top: 2mm; opacity: .8; }
.back-made { font-size: ${round1(m.smallPt * 0.85)}pt; margin-top: 8mm; opacity: .55; letter-spacing: .14em; text-transform: uppercase; }
`;
}

const SCREEN_CSS = `
@media screen {
  body.screen { background: #E9E4DA; padding: 22px 0 48px; }
  body.screen .page { margin: 0 auto 22px; box-shadow: 0 1px 2px rgba(0,0,0,.06), 0 8px 24px rgba(40,30,20,.14); }
}`;

function screenScript(m: Metrics) {
  const pagePx = (m.pageW / 25.4) * 96;
  return `<script>(function(){function fit(){var w=document.documentElement.clientWidth-24;var z=Math.min(1,w/${pagePx.toFixed(1)});document.body.style.zoom=z;}fit();window.addEventListener('resize',fit);})();</script>`;
}

export { PT_TO_MM };
