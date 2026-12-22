/** A photo stored by the app. `ref` is platform specific (IndexedDB key on web, file URI on mobile). */
export interface PhotoRef {
  id: string;
  ref: string;
  width: number;
  height: number;
  caption?: string;
}

/** How one entry (one chapter / day / place) is laid out in the book. */
export type EntryLayout =
  | 'hero' // one big photo on top, text below
  | 'full-bleed' // photo fills the whole page, title on top of it, text follows
  | 'side-by-side' // photo left, text right
  | 'grid' // title + text, then a grid of 2–4 photos
  | 'text-first'; // text first, photos after

export interface JournalEntry {
  id: string;
  title: string;
  date?: string; // ISO date (yyyy-mm-dd)
  location?: string;
  /** e.g. "3,200 m" (shown by the expedition style) */
  elevation?: string;
  /** e.g. "9.08° N, 38.76° E" */
  coordinates?: string;
  text: string; // plain text, blank line = new paragraph
  highlight?: string; // optional pull-quote
  photos: PhotoRef[];
  layout: EntryLayout;
}

export type PageSizeId = 'A5' | 'A4' | 'Letter' | 'Square';

export interface Journal {
  id: string;
  title: string;
  subtitle?: string;
  destination?: string;
  author?: string;
  startDate?: string;
  endDate?: string;
  coverPhoto?: PhotoRef;
  dedication?: string;
  templateId: string;
  entries: JournalEntry[];
  createdAt: string;
  updatedAt: string;
}

export type FontId =
  | 'playfair'
  | 'lora'
  | 'cormorant'
  | 'merriweather'
  | 'inter'
  | 'montserrat'
  | 'josefin'
  | 'oswald'
  | 'caveat'
  | 'courier'
  | 'fraunces'
  | 'jost';

export type CoverStyle = 'full-photo' | 'framed' | 'typographic' | 'split' | 'masthead' | 'gallery';
/** Decorative personality: adds motifs without changing how pages are measured. */
export type Personality = 'classic' | 'editorial' | 'photobook' | 'expedition' | 'scrapbook' | 'magazine';
export type GridStyle = 'even' | 'asymmetric' | 'scattered';
export type PhotoStyle = 'clean' | 'polaroid' | 'tape' | 'rounded';
export type Divider = 'none' | 'line' | 'ornament' | 'dots' | 'hairline' | 'route';
export type Margin = 'narrow' | 'normal' | 'wide';

/** A book template. Built-in templates are read only; custom ones are copies the user edits. */
export interface BookTemplate {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  basedOn?: string;
  pageSize: PageSizeId;
  fonts: { heading: FontId; body: FontId };
  fontScale: number; // 0.85 – 1.2
  weights: { heading: 300 | 400 | 600 | 700; body: 300 | 400 };
  colors: {
    page: string;
    text: string;
    muted: string;
    accent: string;
    cover: string;
    coverText: string;
  };
  photoStyle: PhotoStyle;
  personality: Personality;
  gridStyle: GridStyle;
  /** paper grain on every page */
  texture: boolean;
  /** "No. 01" / "Chapter 01" above each entry title */
  chapterNumbers: boolean;
  coverStyle: CoverStyle;
  margin: Margin;
  headingCase: 'normal' | 'upper';
  align: 'left' | 'center';
  divider: Divider;
  showContents: boolean;
  showPageNumbers: boolean;
  defaultLayout: EntryLayout;
}
