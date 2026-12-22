import { SAMPLE_PHOTOS, demoRef } from '@tj/core';

/**
 * Older demo copies ("Highlands & Crater Lakes") use `sample_N` slots. Each slot gets the photo that
 * matches what its captions describe, so those copies show real pictures that fit their stories.
 */
const LEGACY: Record<string, string> = {
  sample_0: 'entoto.jpg', // cover, "the city waking up below the eucalyptus forest"
  sample_1: 'highland-forest.jpg', // "fog in the valley"
  sample_2: 'bishoftu-resort.jpg', // Bishoftu
  sample_3: 'bishoftu-lake.jpg', // "Lake Hora"
  sample_4: 'highland-forest.jpg',
  sample_5: 'highland-forest.jpg', // "light through the junipers", "trail markers"
};

/** The demo journals' real photos, served from /public/demo. */
export function demoPhotoUrl(ref: string): string | undefined {
  if (LEGACY[ref]) return `/demo/${LEGACY[ref]}`;
  const i = SAMPLE_PHOTOS.findIndex((_, n) => demoRef(n) === ref);
  return i < 0 ? undefined : `/demo/${SAMPLE_PHOTOS[i].file}`;
}

export function demoPhotoSrc(): Record<string, string> {
  return Object.fromEntries(SAMPLE_PHOTOS.map((p, i) => [demoRef(i), `/demo/${p.file}`]));
}
