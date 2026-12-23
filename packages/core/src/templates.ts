import type { BookTemplate, FontId, PageSizeId, EntryLayout } from './types';

type FontKind = 'serif' | 'sans' | 'hand' | 'mono';

export const FONTS: Record<FontId, { label: string; css: string; google?: string; kind: FontKind }> = {
  fraunces: { label: 'Fraunces (editorial)', css: "'Fraunces', Georgia, serif", google: 'Fraunces:ital,wght@0,300;0,400;0,600;1,300;1,400', kind: 'serif' },
  cormorant: { label: 'Cormorant Garamond', css: "'Cormorant Garamond', Garamond, serif", google: 'Cormorant+Garamond:ital,wght@0,300;0,400;0,600;1,300;1,400', kind: 'serif' },
  playfair: { label: 'Playfair Display', css: "'Playfair Display', Georgia, serif", google: 'Playfair+Display:ital,wght@0,400;0,600;0,700;1,400', kind: 'serif' },
  lora: { label: 'Lora', css: "'Lora', Georgia, serif", google: 'Lora:ital,wght@0,400;0,600;1,400', kind: 'serif' },
  merriweather: { label: 'Merriweather', css: "'Merriweather', Georgia, serif", google: 'Merriweather:ital,wght@0,300;0,400;0,700;1,400', kind: 'serif' },
  inter: { label: 'Inter', css: "'Inter', 'Helvetica Neue', Arial, sans-serif", google: 'Inter:wght@300;400;600;700', kind: 'sans' },
  jost: { label: 'Jost (thin)', css: "'Jost', 'Futura', 'Helvetica Neue', Arial, sans-serif", google: 'Jost:ital,wght@0,300;0,400;0,600;1,300', kind: 'sans' },
  montserrat: { label: 'Montserrat', css: "'Montserrat', 'Helvetica Neue', Arial, sans-serif", google: 'Montserrat:wght@300;400;600;700', kind: 'sans' },
  josefin: { label: 'Josefin Sans', css: "'Josefin Sans', 'Helvetica Neue', Arial, sans-serif", google: 'Josefin+Sans:wght@300;400;600', kind: 'sans' },
  oswald: { label: 'Oswald', css: "'Oswald', 'Arial Narrow', sans-serif", google: 'Oswald:wght@300;400;600', kind: 'sans' },
  caveat: { label: 'Caveat (handwritten)', css: "'Caveat', 'Comic Sans MS', cursive", google: 'Caveat:wght@400;600;700', kind: 'hand' },
  courier: { label: 'Courier Prime (typewriter)', css: "'Courier Prime', 'Courier New', monospace", google: 'Courier+Prime:ital,wght@0,400;0,700;1,400', kind: 'mono' },
};

/** Ethiopic partner for each kind of Latin font, so Amharic looks intentional, not like a fallback. */
export const ETHIOPIC_PAIR: Record<FontKind, { family: string; google: string }> = {
  serif: { family: 'Noto Serif Ethiopic', google: 'Noto+Serif+Ethiopic:wght@300;400;600;700' },
  sans: { family: 'Noto Sans Ethiopic', google: 'Noto+Sans+Ethiopic:wght@300;400;600;700' },
  hand: { family: 'Noto Sans Ethiopic', google: 'Noto+Sans+Ethiopic:wght@300;400;600;700' },
  mono: { family: 'Noto Sans Ethiopic', google: 'Noto+Sans+Ethiopic:wght@300;400;600;700' },
};

/** Page sizes in millimetres. */
export const PAGE_SIZES: Record<PageSizeId, { label: string; width: number; height: number; baseFontPt: number }> = {
  A5: { label: 'A5 book (148 × 210 mm)', width: 148, height: 210, baseFontPt: 10.5 },
  A4: { label: 'A4 magazine (210 × 297 mm)', width: 210, height: 297, baseFontPt: 11.5 },
  Letter: { label: 'US Letter (8.5 × 11 in)', width: 215.9, height: 279.4, baseFontPt: 11.5 },
  Square: { label: 'Square photo book (210 × 210 mm)', width: 210, height: 210, baseFontPt: 10.5 },
};

export const LAYOUTS: Record<EntryLayout, { label: string; hint: string }> = {
  hero: { label: 'Hero photo', hint: 'One big photo, story below' },
  'full-bleed': { label: 'Full page photo', hint: 'Photo fills the page, title on top' },
  'side-by-side': { label: 'Side by side', hint: 'Photo and text next to each other' },
  grid: { label: 'Photo grid', hint: 'Story, then 2–4 photos' },
  'text-first': { label: 'Story first', hint: 'Text first, photos after' },
  gallery: { label: 'Full-page photos', hint: 'Every photo edge to edge, like a magazine' },
  custom: { label: 'Custom', hint: 'Place photos and text anywhere, page by page' },
};

const base = {
  builtIn: true,
  fontScale: 1,
  showContents: true,
  showPageNumbers: true,
  texture: false,
  chapterNumbers: false,
} as const;

export const BUILT_IN_TEMPLATES: BookTemplate[] = [
  {
    ...base,
    id: 'editorial',
    name: 'Editorial',
    description: 'A luxury travel magazine: warm ivory, big photos, elegant serif, quiet labels.',
    pageSize: 'A4',
    fonts: { heading: 'cormorant', body: 'inter' },
    weights: { heading: 400, body: 300 },
    fontScale: 0.95,
    colors: { page: '#FAF6EF', text: '#1E1B18', muted: '#8C8177', accent: '#B5603C', cover: '#1E1B18', coverText: '#FAF6EF' },
    photoStyle: 'clean',
    personality: 'editorial',
    gridStyle: 'asymmetric',
    coverStyle: 'masthead',
    margin: 'wide',
    headingCase: 'normal',
    align: 'left',
    divider: 'hairline',
    chapterNumbers: true,
    defaultLayout: 'hero',
  },
  {
    ...base,
    id: 'minimal',
    name: 'Photobook',
    description: 'Photography first. Off-white pages, thin type, almost no decoration.',
    pageSize: 'Square',
    fonts: { heading: 'jost', body: 'jost' },
    weights: { heading: 300, body: 300 },
    fontScale: 0.95,
    colors: { page: '#FBFBF9', text: '#2B2B29', muted: '#9A9A95', accent: '#7D8A82', cover: '#FBFBF9', coverText: '#2B2B29' },
    photoStyle: 'clean',
    personality: 'photobook',
    gridStyle: 'even',
    coverStyle: 'gallery',
    margin: 'wide',
    headingCase: 'upper',
    align: 'center',
    divider: 'hairline',
    defaultLayout: 'full-bleed',
  },
  {
    ...base,
    id: 'adventure',
    name: 'Trail Adventure',
    description: 'Expedition notebook: forest, sand and burnt orange, contour maps, elevation and coordinates.',
    pageSize: 'A5',
    fonts: { heading: 'oswald', body: 'merriweather' },
    weights: { heading: 600, body: 300 },
    fontScale: 0.95,
    colors: { page: '#EFE8DA', text: '#2A2A28', muted: '#6E6A60', accent: '#C8622A', cover: '#23402F', coverText: '#EFE8DA' },
    photoStyle: 'clean',
    personality: 'expedition',
    gridStyle: 'even',
    coverStyle: 'full-photo',
    margin: 'normal',
    headingCase: 'upper',
    align: 'left',
    divider: 'route',
    chapterNumbers: true,
    defaultLayout: 'full-bleed',
  },
  {
    ...base,
    id: 'scrapbook',
    name: 'Vintage Scrapbook',
    description: 'Cream paper, polaroids, washi tape, stamps and handwritten notes.',
    pageSize: 'Square',
    fonts: { heading: 'caveat', body: 'courier' },
    weights: { heading: 700, body: 400 },
    fontScale: 0.95,
    colors: { page: '#F3EAD8', text: '#3A2F28', muted: '#8C7B6B', accent: '#B4442F', cover: '#E6D6B8', coverText: '#3A2F28' },
    photoStyle: 'polaroid',
    personality: 'scrapbook',
    gridStyle: 'scattered',
    coverStyle: 'framed',
    margin: 'normal',
    headingCase: 'normal',
    align: 'center',
    divider: 'dots',
    texture: true,
    defaultLayout: 'grid',
  },
  {
    ...base,
    id: 'classic',
    name: 'Classic Journal',
    description: 'Warm cream paper, elegant serif type. Like a hardcover travel book.',
    pageSize: 'A5',
    fonts: { heading: 'playfair', body: 'lora' },
    weights: { heading: 600, body: 400 },
    colors: { page: '#FBF7EF', text: '#2B2621', muted: '#8A7F72', accent: '#A0522D', cover: '#2F3E2E', coverText: '#F6EFE2' },
    photoStyle: 'clean',
    personality: 'classic',
    gridStyle: 'even',
    coverStyle: 'framed',
    margin: 'normal',
    headingCase: 'normal',
    align: 'left',
    divider: 'ornament',
    defaultLayout: 'hero',
  },
  {
    ...base,
    id: 'magazine',
    name: 'Bold Magazine',
    description: 'Big headlines, split cover, strong colour.',
    pageSize: 'A4',
    fonts: { heading: 'montserrat', body: 'cormorant' },
    weights: { heading: 700, body: 400 },
    fontScale: 1.05,
    colors: { page: '#FFFFFF', text: '#1A1A1A', muted: '#777777', accent: '#E4572E', cover: '#1A1A1A', coverText: '#FFFFFF' },
    photoStyle: 'clean',
    personality: 'magazine',
    gridStyle: 'asymmetric',
    coverStyle: 'split',
    margin: 'narrow',
    headingCase: 'upper',
    align: 'left',
    divider: 'line',
    chapterNumbers: true,
    defaultLayout: 'side-by-side',
  },
];

/** Fill in fields added after a custom template was saved (older app versions). */
export function normalizeTemplate(t: BookTemplate): BookTemplate {
  if (t.personality && t.weights && t.gridStyle) return t;
  const parent = BUILT_IN_TEMPLATES.find((b) => b.id === (t.basedOn ?? t.id)) ?? BUILT_IN_TEMPLATES[4];
  return {
    ...t,
    weights: t.weights ?? parent.weights,
    personality: t.personality ?? parent.personality,
    gridStyle: t.gridStyle ?? parent.gridStyle,
    texture: t.texture ?? parent.texture,
    chapterNumbers: t.chapterNumbers ?? parent.chapterNumbers,
  };
}

export function findTemplate(id: string, custom: BookTemplate[] = []): BookTemplate {
  const c = custom.find((t) => t.id === id);
  if (c) return normalizeTemplate(c);
  return BUILT_IN_TEMPLATES.find((t) => t.id === id) ?? BUILT_IN_TEMPLATES[0];
}

/** Make an editable copy of any template. */
export function customizeTemplate(from: BookTemplate, id: string, name?: string): BookTemplate {
  return {
    ...(JSON.parse(JSON.stringify(normalizeTemplate(from))) as BookTemplate),
    id,
    name: name ?? `${from.name} (my version)`,
    builtIn: false,
    basedOn: from.builtIn ? from.id : from.basedOn ?? from.id,
  };
}

/** Brand palette of the app itself. */
export const BRAND = {
  ivory: '#FAF6EF',
  sand: '#E9DFCF',
  sage: '#A3B09A',
  forest: '#2F4A3A',
  terracotta: '#C0653F',
  ink: '#1E1B18',
};

/** Curated colour palettes for quick custom templates. */
export const PALETTES: { name: string; colors: BookTemplate['colors'] }[] = [
  ...BUILT_IN_TEMPLATES.map((t) => ({ name: t.name, colors: t.colors })),
  { name: 'Ivory & forest', colors: { page: BRAND.ivory, text: BRAND.ink, muted: '#8C8177', accent: BRAND.terracotta, cover: BRAND.forest, coverText: BRAND.ivory } },
  { name: 'Sage', colors: { page: '#F6F5EF', text: '#26302A', muted: '#7F8A80', accent: '#6F8566', cover: '#A3B09A', coverText: '#1E1B18' } },
  { name: 'Highland sunrise', colors: { page: '#FFF8F0', text: '#2D1E2F', muted: '#9A8478', accent: '#E07A5F', cover: '#3D405B', coverText: '#F4F1DE' } },
  { name: 'Lake blue', colors: { page: '#F5F9FB', text: '#16324F', muted: '#6E8598', accent: '#2A9D8F', cover: '#16324F', coverText: '#F5F9FB' } },
  { name: 'Coffee', colors: { page: '#F7F1E8', text: '#3B2A20', muted: '#8E7765', accent: '#7B3F00', cover: '#3B2A20', coverText: '#F7F1E8' } },
  { name: 'Night sky', colors: { page: '#14171F', text: '#E9E6DF', muted: '#8B8F9A', accent: '#F2C14E', cover: '#0B0D12', coverText: '#F2C14E' } },
];

export const PERSONALITIES: Record<BookTemplate['personality'], string> = {
  editorial: 'Editorial',
  photobook: 'Photobook',
  expedition: 'Expedition',
  scrapbook: 'Scrapbook',
  classic: 'Classic',
  magazine: 'Bold magazine',
};
