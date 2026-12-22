/** Renders the demo journal with every built-in template into ./samples/*.html (print-ready). */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUILT_IN_TEMPLATES, SAMPLE_JOURNAL, renderBookHtml, samplePhotoSrc, paginate } from '../src';

const out = join(process.cwd(), '..', '..', 'samples');
mkdirSync(out, { recursive: true });
for (const t of BUILT_IN_TEMPLATES) {
  const html = renderBookHtml({ ...SAMPLE_JOURNAL, templateId: t.id }, t, { photoSrc: samplePhotoSrc() });
  writeFileSync(join(out, `${t.id}.html`), html);
  console.log(`${t.id}: ${paginate(SAMPLE_JOURNAL, t).pages.length} pages`);
}
