/**
 * Custom pages: photos and text boxes the user places anywhere. Shared by the renderer (book, PDF)
 * and the web page editor, so both draw the boxes with exactly the same styles.
 */
import type { BookTemplate, FreeItem, FreePage, JournalEntry, PhotoRef } from './types';
import { FONTS } from './templates';
import { uid } from './factory';
import type { Metrics } from './layout';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function date(iso?: string) {
  if (!iso) return '';
  const [y, mo, d] = iso.split('-').map(Number);
  return mo >= 1 && mo <= 12 ? `${d ? `${d} ` : ''}${MONTHS[mo - 1]} ${y}` : iso;
}

export const BIND_LABELS: Record<NonNullable<FreeItem['bind']>, string> = {
  title: 'Memory title',
  story: 'Story',
  meta: 'Date and place',
  quote: 'Line to remember',
};

/** The words a text box shows: its own text, or the memory's live title/story/etc. */
export function freeText(item: FreeItem, e: JournalEntry): string {
  switch (item.bind) {
    case 'title':
      return e.title || 'Untitled';
    case 'story':
      return e.text;
    case 'meta':
      return [date(e.date), e.location].filter(Boolean).join(' · ');
    case 'quote':
      return e.highlight ? `“${e.highlight}”` : '';
    default:
      return item.text ?? '';
  }
}

export function freePhoto(item: FreeItem, e: JournalEntry): PhotoRef | undefined {
  return item.photoId ? e.photos.find((p) => p.id === item.photoId) : undefined;
}

export interface FreeFonts {
  heading: string;
  body: string;
}

export function freeFonts(t: BookTemplate): FreeFonts {
  return { heading: FONTS[t.fonts.heading].css, body: FONTS[t.fonts.body].css };
}

/** Default point size per role, from the template's measurements. */
export function roleSize(role: FreeItem['role'], m: Pick<Metrics, 'bodyPt' | 'headingPt' | 'smallPt'>): number {
  return role === 'heading' ? m.headingPt : role === 'label' ? m.smallPt : m.bodyPt;
}

/** CSS (kebab-case) for a text box's words. Position is handled separately. */
export function freeTextCss(item: FreeItem, t: BookTemplate, m: Pick<Metrics, 'bodyPt' | 'headingPt' | 'smallPt'>, fonts: FreeFonts): Record<string, string> {
  const role = item.role ?? 'body';
  const c = t.colors;
  const color = { text: c.text, accent: c.accent, muted: c.muted, light: '#ffffff' }[item.color ?? (role === 'label' ? 'muted' : 'text')];
  const size = item.size ?? roleSize(role, m);
  const upper = role === 'label' || (role === 'heading' && t.headingCase === 'upper');
  return {
    'font-family': role === 'heading' ? fonts.heading : fonts.body,
    'font-size': `${size}pt`,
    'font-weight': String(item.bold ? 700 : role === 'heading' ? t.weights.heading : t.weights.body),
    'font-style': item.italic ? 'italic' : 'normal',
    'line-height': role === 'heading' ? '1.12' : '1.5',
    'letter-spacing': role === 'label' ? '.16em' : upper ? '.06em' : 'normal',
    'text-transform': upper ? 'uppercase' : 'none',
    'text-align': item.align ?? 'left',
    color,
    'white-space': 'pre-wrap',
    'overflow-wrap': 'break-word',
    hyphens: 'auto',
    overflow: 'hidden',
  };
}

/** CSS for a photo box's frame, matching the template's photo style. */
export function freePhotoCss(t: BookTemplate): Record<string, string> {
  switch (t.photoStyle) {
    case 'rounded':
      return { 'border-radius': '3mm', overflow: 'hidden' };
    case 'polaroid':
    case 'tape':
      return { background: '#fff', padding: '2mm', 'box-shadow': '0 .6mm 2mm rgba(0,0,0,.18)' };
    default:
      return { overflow: 'hidden' };
  }
}

export const cssText = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';');

const pct = (n: number) => `${Math.round(n * 10000) / 100}%`;
export const boxCss = (i: FreeItem) => `left:${pct(i.x)};top:${pct(i.y)};width:${pct(i.w)};height:${pct(i.h)}`;

/** A first page for a memory switched to Custom: its title, date and place, first photo and story. */
export function starterPage(e: JournalEntry, m: Pick<Metrics, 'pageW' | 'pageH' | 'margin' | 'headingPt' | 'bodyPt' | 'smallPt' | 'footerMm'>): FreePage {
  const mx = m.margin / m.pageW;
  const my = m.margin / m.pageH;
  const w = 1 - mx * 2;
  const bottom = 1 - my - m.footerMm / m.pageH;
  const items: FreeItem[] = [];
  let y = my;
  const add = (it: Omit<FreeItem, 'id'>) => items.push({ id: uid('fi_'), ...it });
  const lineH = (pt: number, lh: number) => (pt * 0.3528 * lh) / m.pageH;
  add({ kind: 'text', bind: 'meta', role: 'label', x: mx, y, w, h: lineH(m.smallPt, 1.5) * 1.4 });
  y += lineH(m.smallPt, 1.5) * 1.4 + 0.008;
  const titleH = lineH(m.headingPt, 1.12) * 2.1;
  add({ kind: 'text', bind: 'title', role: 'heading', x: mx, y, w, h: titleH });
  y += titleH + 0.02;
  const photo = e.photos[0];
  if (photo) {
    const ph = Math.min(0.42, ((w * m.pageW) / (photo.width / photo.height || 1.5)) / m.pageH);
    add({ kind: 'photo', photoId: photo.id, x: mx, y, w, h: ph });
    y += ph + 0.025;
  }
  add({ kind: 'text', bind: 'story', role: 'body', x: mx, y, w, h: Math.max(0.1, bottom - y) });
  return { id: uid('fp_'), items };
}

export function blankPage(): FreePage {
  return { id: uid('fp_'), items: [] };
}

/** The pages a custom memory prints: its own, or a starter page if it has none yet. */
export function customPages(e: JournalEntry, m: Parameters<typeof starterPage>[1]): FreePage[] {
  return e.pages?.length ? e.pages : [starterPage(e, m)];
}
