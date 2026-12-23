'use client';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PAGE_SIZES, paginate, renderPaginatedBook, type BookTemplate, type Journal } from '@tj/core';

const PX_PER_MM = 96 / 25.4;

/** The cover and first entry page side by side, scaled to fit a box. */
export function Spread({ journal, template, photoSrc, height, width }: { journal: Journal; template: BookTemplate; photoSrc: Record<string, string>; height: number; width: number }) {
  const html = useMemo(() => {
    const book = paginate(journal, template);
    const first = journal.entries[0] ? book.entryStartPage[journal.entries[0].id] : 2;
    const doc = renderPaginatedBook(journal, template, book, { photoSrc });
    const extra = `<style>body{display:flex;gap:6mm;padding:6mm;background:transparent}.page{flex:none;box-shadow:0 1mm 4mm rgba(0,0,0,.2)}.page:not(:nth-child(1)):not(:nth-child(${first})){display:none}</style>`;
    return doc.replace('</head>', `${extra}</head>`);
  }, [journal, template, photoSrc]);
  const size = PAGE_SIZES[template.pageSize];
  const w = (size.width * 2 + 18) * PX_PER_MM;
  const h = (size.height + 12) * PX_PER_MM;
  // fit the box it is in, so a phone narrower than `width` still shows both pages whole
  const box = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(width);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setAvail(Math.min(width, el.clientWidth - 16));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  const scale = Math.min(height / h, avail / w);
  const boxH = Math.min(height, h * scale + 8);
  return (
    <div ref={box} style={{ position: 'relative', width: '100%', height: boxH, overflow: 'hidden' }}>
      <iframe
        title={`${template.name} preview`}
        srcDoc={html}
        style={{ position: 'absolute', border: 0, pointerEvents: 'none', width: w, height: h, transformOrigin: '0 0', transform: `scale(${scale})`, left: `calc(50% - ${(w * scale) / 2}px)`, top: (boxH - h * scale) / 2 }}
      />
    </div>
  );
}
