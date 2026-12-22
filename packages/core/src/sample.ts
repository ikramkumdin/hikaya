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

function photo(n: number, caption?: string, portrait = false): PhotoRef {
  return { id: `sample_${n}`, ref: `sample_${n}`, width: portrait ? 1000 : 1500, height: portrait ? 1400 : 1000, caption };
}

export const SAMPLE_JOURNAL: Journal = {
  id: 'sample',
  title: 'Highlands & Crater Lakes',
  subtitle: 'Three weekends around Addis Ababa',
  destination: 'Ethiopian Highlands',
  author: 'Ekram',
  startDate: '2026-12-19',
  endDate: '2027-01-10',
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
      photos: [photo(0, 'The city waking up below the eucalyptus forest'), photo(5, 'Trail markers'), photo(1, 'Fog in the valley')],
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
      photos: [photo(2), photo(3, 'Lake Hora'), photo(1, 'Birds at the shore'), photo(2, 'Reflections at sunset')],
      text:
        'Bishoftu is less than an hour from the city, but it feels like another world. Each crater holds its own lake, and each lake has its own colour.\n\nWe walked around Lake Hora in the afternoon and waited for golden hour. The water became a mirror and the birds came down to the shore.',
    },
    {
      id: 'e3',
      title: 'Into the Old Forest',
      date: '2027-01-10',
      location: 'Menagesha Suba',
      elevation: '2,900 m',
      coordinates: '8.97° N, 38.55° E',
      layout: 'side-by-side',
      photos: [photo(5, 'Light through the junipers', true), photo(1), photo(5)],
      text:
        'Menagesha is one of the oldest protected forests in Africa. The trees are huge and the light comes down in thin lines.\n\nThis was my macro day: moss, bark, tiny flowers and one very patient beetle.',
    },
  ],
};

export function samplePhotoSrc(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < 6; i++) out[`sample_${i}`] = placeholderPhoto(i);
  return out;
}
