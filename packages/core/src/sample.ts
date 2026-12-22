import type { Journal, PhotoRef } from './types';

const SCENES = [
  { sky: ['#F6C27A', '#F28C6B'], hills: ['#7A6C8F', '#4E4A6B', '#2E2C45'], sun: '#FFF1C9' }, // sunrise
  { sky: ['#BFE3F2', '#E8F4F8'], hills: ['#7FAF8A', '#4F8A63', '#2E5E43'], sun: '#FFFFFF' }, // green hills
  { sky: ['#8EC5E8', '#D9EEF7'], hills: ['#5C8FA8', '#3E6E87', '#24495C'], sun: '#FFFFFF' }, // lake
  { sky: ['#F3D9B1', '#EAB676'], hills: ['#B07D48', '#8A5A2B', '#5E3B1A'], sun: '#FFF6E0' }, // dry highland
  { sky: ['#2B2E4A', '#53354A'], hills: ['#1F2233', '#15172A', '#0C0D1A'], sun: '#F7E7B4' }, // night
  { sky: ['#D7E8D0', '#F2F6EE'], hills: ['#9DBF8E', '#6E9E62', '#3F6B3A'], sun: '#FFFFFF' }, // forest
];

/** A simple illustrated landscape as an SVG data URL. Used for template previews and the demo book. */
export function placeholderPhoto(seed: number, w = 1500, h = 1000): string {
  const s = SCENES[seed % SCENES.length];
  const ridge = (y: number, amp: number, k: number) => {
    let d = `M0 ${h}`;
    for (let x = 0; x <= w; x += w / 12) {
      const yy = y + Math.sin((x / w) * Math.PI * (2 + k) + seed + k) * amp + Math.cos((x / w) * 7 + k * 3) * amp * 0.35;
      d += ` L${x.toFixed(0)} ${yy.toFixed(0)}`;
    }
    return `${d} L${w} ${h} Z`;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.sky[0]}"/><stop offset="1" stop-color="${s.sky[1]}"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>
<circle cx="${w * (0.25 + (seed % 3) * 0.22)}" cy="${h * 0.32}" r="${h * 0.08}" fill="${s.sun}" opacity=".9"/>
<path d="${ridge(h * 0.55, h * 0.07, 1)}" fill="${s.hills[0]}"/>
<path d="${ridge(h * 0.68, h * 0.06, 2)}" fill="${s.hills[1]}"/>
<path d="${ridge(h * 0.82, h * 0.04, 3)}" fill="${s.hills[2]}"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Demo photos. Refs are `demo_<name>`; each app supplies the picture (the web app ships real photos,
 * anywhere else falls back to a drawn placeholder). Older demo copies use `sample_N`, which always
 * stays a drawn placeholder so their pictures never change under them.
 */
export const SAMPLE_PHOTOS = [
  { file: 'entoto.jpg', width: 335, height: 597 },
  { file: 'bishoftu-lake.jpg', width: 678, height: 452 },
  { file: 'bishoftu-resort.jpg', width: 447, height: 447 },
  { file: 'highland-forest.jpg', width: 678, height: 452 },
  { file: 'erta-ale.jpg', width: 586, height: 522 },
  { file: 'dallol.jpg', width: 678, height: 452 },
] as const;

function photo(n: number, caption?: string): PhotoRef {
  const { width, height } = SAMPLE_PHOTOS[n];
  const ref = demoRef(n);
  return { id: ref, ref, width, height, caption };
}

export function demoRef(n: number): string {
  return `demo_${SAMPLE_PHOTOS[n].file.replace(/\.jpg$/, '')}`;
}

/** Photos that ship with the app (demo journals) rather than living in the user's storage. */
export function isBuiltInPhoto(ref: string): boolean {
  return ref.startsWith('sample_') || ref.startsWith('demo_');
}

/** A drawn stand-in for a built-in photo. */
export function builtInPlaceholder(ref: string): string {
  if (ref.startsWith('demo_')) return placeholderPhoto(Math.max(0, SAMPLE_PHOTOS.findIndex((_, i) => demoRef(i) === ref)));
  return placeholderPhoto(Number(ref.slice(7)) || 0);
}

export const SAMPLE_JOURNAL: Journal = {
  id: 'sample',
  title: 'From the Highlands to the Danakil',
  subtitle: 'Four journeys across Ethiopia',
  destination: 'Ethiopia',
  author: 'Ekram',
  startDate: '2026-12-19',
  endDate: '2027-01-24',
  dedication: 'For everyone who said yes to the early alarm.',
  templateId: 'editorial',
  coverPhoto: photo(0),
  createdAt: '2026-12-17T00:00:00.000Z',
  updatedAt: '2026-12-17T00:00:00.000Z',
  entries: [
    {
      id: 'e1',
      title: 'Sunrise on Entoto',
      date: '2026-12-19',
      location: 'Entoto, Addis Ababa',
      elevation: '3,200 m',
      coordinates: '9.10° N, 38.76° E',
      layout: 'hero',
      photos: [photo(0, 'First light over the hills from the viewpoint')],
      text:
        'We left at five, when the city was still dark and quiet. The road up the mountain was cold and the air smelled of eucalyptus and wood smoke.\n\nAt the top the sky turned orange, then gold. Addis spread out below us like a map, and for a few minutes nobody said anything.\n\nWe walked for almost three hours through the forest, stopping every few minutes because the light kept changing. My best photos came before nine, exactly as planned.',
      highlight: 'For a few minutes nobody said anything.',
    },
    {
      id: 'e2',
      title: 'The Crater Lakes of Bishoftu',
      date: '2026-12-27',
      location: 'Bishoftu',
      elevation: '1,900 m',
      coordinates: '8.75° N, 38.98° E',
      layout: 'full-bleed',
      photos: [photo(1, 'One of the crater lakes'), photo(2, 'The lakeside from above')],
      text:
        'Bishoftu is less than an hour from the city, but it feels like another world. Each crater holds its own lake, and each lake has its own colour.\n\nWe walked around the lake in the afternoon and waited for golden hour. The water became a mirror and the birds came down to the shore.',
    },
    {
      id: 'e3',
      title: 'Into the Old Forest',
      date: '2027-01-10',
      location: 'Ethiopian Highlands',
      elevation: '2,900 m',
      layout: 'side-by-side',
      photos: [photo(3, 'Forest climbing up to the peaks')],
      text:
        'Some of the oldest forests in Africa grow in these highlands. The trees are huge and the light comes down in thin lines.\n\nThis was my macro day: moss, bark, tiny flowers and one very patient beetle.',
    },
    {
      id: 'e4',
      title: 'Fire and Salt in the Danakil',
      date: '2027-01-24',
      location: 'Erta Ale & Dallol, Afar',
      elevation: '−125 m',
      layout: 'text-first',
      photos: [photo(4, 'The lava lake of Erta Ale at night'), photo(5, 'Salt and colour at Dallol')],
      text:
        'We drove down from the highlands for two days, into one of the hottest places on Earth.\n\nAt night we climbed Erta Ale and watched the lava lake: black crust cracking open, red light underneath. The next morning Dallol looked like another planet, with yellow, green and orange pools steaming in the sun.',
      highlight: 'It looked like the Earth was still being made.',
    },
  ],
};

export function samplePhotoSrc(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < SAMPLE_PHOTOS.length; i++) out[demoRef(i)] = placeholderPhoto(i);
  return out;
}

/** The demo journal (or a copy of an older one, recognised by its built-in photos). */
export function isDemoJournal(j: Journal): boolean {
  return !!j.demo || [j.coverPhoto, ...j.entries.flatMap((e) => e.photos)].some((p) => !!p && isBuiltInPhoto(p.ref));
}
