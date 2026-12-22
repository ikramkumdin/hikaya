import { SAMPLE_PHOTOS, demoRef } from '@tj/core';

/** The demo journal's real photos, served from /public/demo. Only `demo_` refs: old `sample_N` copies keep their drawings. */
export function demoPhotoUrl(ref: string): string | undefined {
  const i = SAMPLE_PHOTOS.findIndex((_, n) => demoRef(n) === ref);
  return i < 0 ? undefined : `/demo/${SAMPLE_PHOTOS[i].file}`;
}

export function demoPhotoSrc(): Record<string, string> {
  return Object.fromEntries(SAMPLE_PHOTOS.map((p, i) => [demoRef(i), `/demo/${p.file}`]));
}
