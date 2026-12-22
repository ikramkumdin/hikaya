'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PAGE_SIZES, paginate, renderPaginatedBook, type BookTemplate, type Journal } from '@tj/core';

const PX_PER_MM = 96 / 25.4;

/** The real cover of a journal, rendered by the book engine and scaled to the card width. */
export function CoverThumb({ journal, template, photoSrc, page = 1 }: { journal: Journal; template: BookTemplate; photoSrc: Record<string, string>; page?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const size = PAGE_SIZES[template.pageSize];
  const pw = size.width * PX_PER_MM;
  const ph = size.height * PX_PER_MM;
  const html = useMemo(() => {
    const book = paginate(journal, template);
    const doc = renderPaginatedBook(journal, template, book, { photoSrc, maxPages: page });
    return page > 1 ? doc.replace('</head>', `<style>.page:not(:nth-child(${page})){display:none}</style></head>`) : doc;
  }, [journal, template, photoSrc, page]);
  return (
    <div ref={ref} className="cover-thumb" style={{ aspectRatio: `${size.width} / ${size.height}` }}>
      {w > 0 && <iframe title={`${journal.title} cover`} srcDoc={html} style={{ width: pw, height: ph, transform: `scale(${w / pw})` }} tabIndex={-1} />}
    </div>
  );
}
