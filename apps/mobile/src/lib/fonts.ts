/**
 * expo-print can create the PDF before web fonts finish loading. To make the PDF use the
 * template's real fonts, we download the Google Fonts files once, keep them in the cache,
 * and embed them in the HTML as data URLs. If the phone is offline, the HTML is used as is
 * (the book then falls back to system fonts).
 */
import { Directory, File, Paths } from 'expo-file-system';

const cacheDir = new Directory(Paths.cache, 'fonts');
const cssCache = new Map<string, string>();

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Keep only the latin / latin-ext / ethiopic blocks, so we download a few files instead of dozens. */
function usefulBlocks(css: string) {
  const blocks = css.split(/(?=\/\*\s*[\w-]+\s*\*\/)/);
  const keep = blocks.filter((b) => /\/\*\s*(latin|latin-ext|ethiopic)\s*\*\//.test(b));
  return keep.length ? keep.join('\n') : css;
}

async function embed(cssUrl: string): Promise<string> {
  const hit = cssCache.get(cssUrl);
  if (hit) return hit;
  if (!cacheDir.exists) cacheDir.create({ intermediates: true });
  const res = await fetch(cssUrl);
  if (!res.ok) throw new Error(`fonts ${res.status}`);
  let css = usefulBlocks(await res.text());
  const urls = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))];
  for (const url of urls) {
    const ext = url.includes('.woff2') ? 'woff2' : url.includes('.woff') ? 'woff' : 'ttf';
    const file = new File(cacheDir, `${hash(url)}.${ext}`);
    if (!file.exists) await File.downloadFileAsync(url, file);
    const mime = ext === 'ttf' ? 'font/ttf' : `font/${ext}`;
    css = css.split(url).join(`data:${mime};base64,${await file.base64()}`);
  }
  cssCache.set(cssUrl, css);
  return css;
}

export async function inlineGoogleFonts(html: string): Promise<string> {
  const m = html.match(/<link href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)" rel="stylesheet">/);
  if (!m) return html;
  try {
    const css = await embed(m[1].replace(/&amp;/g, '&'));
    return html.replace(m[0], `<style>${css}</style>`);
  } catch {
    return html;
  }
}
