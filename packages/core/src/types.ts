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
  | 'text-first' // text first, photos after
  | 'gallery' // magazine style: every photo edge to edge, landscapes two to a page
  | 'custom'; // pages the user designs by hand: photos and text boxes placed anywhere

/** A box on a custom page. Position and size are fractions (0–1) of the page, so they survive page-size changes. */
export interface FreeItem {
  id: string;
  kind: 'photo' | 'text';
  x: number;
  y: number;
  w: number;
  h: number;
  /** photo boxes: which of the memory's photos (PhotoRef.id); empty = an empty frame */
  photoId?: string;
  /** photos: fill the box and crop (default), or show the whole photo */
  fit?: 'cover' | 'contain';
  /** text boxes: own words, or a live link to the memory's title, story, etc. */
  text?: string;
  bind?: 'title' | 'story' | 'meta' | 'quote';
  role?: 'heading' | 'body' | 'label';
  /** points */
  size?: number;
  align?: 'left' | 'center' | 'right';
  color?: 'text' | 'accent' | 'muted' | 'light';
  bold?: boolean;
  italic?: boolean;
}

/** One hand-designed page. Items are drawn in order, so later items sit on top. */
export interface FreePage {
  id: string;
  items: FreeItem[];
}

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
  /** the pages of a 'custom' memory */
  pages?: FreePage[];
  /** a trip's title page (made when trips are put together in one book) */
  titlePage?: boolean;
}

/**
 * A journal: several trips in one book (a year, a month, a season). It only points at the trips, so editing a trip
 * changes every journal it is in. (In code a single trip is still a `Journal`.)
 */
export interface TripBook {
  id: string;
  title: string;
  subtitle?: string;
  author?: string;
  /** the journal's own cover; otherwise the first trip's */
  coverPhoto?: PhotoRef;
  dedication?: string;
  templateId: string;
  /** the trips in it, in your order when `order` is 'custom' */
  tripIds: string[];
  order: 'date' | 'custom';
  /** a title page before each trip (its cover, name, place and dates) */
  chapterPages: boolean;
  createdAt: string;
  updatedAt: string;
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
  /** the sample journal from "Open the demo" */
  demo?: boolean;
  /** a trip you're still planning (not taken yet): its budget, and its wish in the shared wishlist (MIZAN, Lifolio) */
  plan?: { budget?: number; currency?: string; wishId?: string };
  /** a trip you took, added to Lifolio as a travel experience (its id on the shared wishlist) */
  wishId?: string;
  /** shown only inside its journal(s), not in the list of trips */
  hidden?: boolean;
  /** where the trip is on the map, when you placed it yourself ("6.2° N, 36.6° E") */
  coordinates?: string;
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
