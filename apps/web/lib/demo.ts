import { SAMPLE_PHOTOS } from '@tj/core';

/** The demo journal's real photos, served from /public/demo. */
export function demoPhotoUrl(ref: string): string | undefined {
  const n = Number(ref.replace('sample_', ''));
  const p = SAMPLE_PHOTOS[n];
  return p ? `/demo/${p.file}` : undefined;
}

export function demoPhotoSrc(): Record<string, string> {
  return Object.fromEntries(SAMPLE_PHOTOS.map((p, i) => [`sample_${i}`, `/demo/${p.file}`]));
}
