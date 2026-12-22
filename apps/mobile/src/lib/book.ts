import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { PAGE_SIZES, allPhotos, renderBookHtml, renderFlipbookHtml, type BookTemplate, type Journal } from '@tj/core';
import { inlineGoogleFonts } from './fonts';
import { photoDataUrls, writeBundle } from './storage';

const MM_TO_PT = 72 / 25.4;

/** 'pages' = scrolling pages, 'book' = flipbook with page turns. Uses small photos for speed. */
export async function previewHtml(j: Journal, t: BookTemplate, mode: 'pages' | 'book' = 'pages', startPage = 1) {
  const photoSrc = await photoDataUrls(allPhotos(j), 'small');
  return mode === 'book' ? renderFlipbookHtml(j, t, { photoSrc, startPage }) : renderBookHtml(j, t, { photoSrc, mode: 'screen' });
}

function pdfName(title: string) {
  return `${(title || 'Travel Journal').replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Travel Journal'}.pdf`;
}

/** Full-resolution, print-ready PDF. Returns the file URI. */
export async function makePdf(j: Journal, t: BookTemplate): Promise<string> {
  const photoSrc = await photoDataUrls(allPhotos(j), 'full');
  const html = await inlineGoogleFonts(renderBookHtml(j, t, { photoSrc, mode: 'print' }));
  const size = PAGE_SIZES[t.pageSize];
  const { uri } = await Print.printToFileAsync({
    html,
    width: Math.round(size.width * MM_TO_PT),
    height: Math.round(size.height * MM_TO_PT),
    margins: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  const dest = new File(Paths.cache, pdfName(j.title));
  if (dest.exists) dest.delete();
  new File(uri).move(dest);
  return dest.uri;
}

export async function sharePdf(j: Journal, t: BookTemplate) {
  const uri = await makePdf(j, t);
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: j.title });
}

/** Send straight to a printer (AirPrint / Android print service). */
export async function printBook(j: Journal, t: BookTemplate) {
  const photoSrc = await photoDataUrls(allPhotos(j), 'full');
  const html = await inlineGoogleFonts(renderBookHtml(j, t, { photoSrc, mode: 'print' }));
  const size = PAGE_SIZES[t.pageSize];
  await Print.printAsync({ html, width: Math.round(size.width * MM_TO_PT), height: Math.round(size.height * MM_TO_PT), margins: { top: 0, right: 0, bottom: 0, left: 0 } });
}

export async function shareBundle(j: Journal, templates: BookTemplate[]) {
  const name = `${pdfName(j.title).replace(/\.pdf$/, '')}.journal.json`;
  const uri = await writeBundle(j, templates, name);
  await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Send journal' });
}
