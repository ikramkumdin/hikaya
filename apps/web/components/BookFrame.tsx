'use client';
import { useEffect, useRef } from 'react';

/** Shows a rendered book in an iframe and keeps the scroll position when the book updates. */
export function BookFrame({ html, className, title = 'Book preview' }: { html: string; className?: string; title?: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const scroll = useRef(0);

  useEffect(() => {
    const f = ref.current;
    if (!f) return;
    const win = f.contentWindow;
    if (win) scroll.current = win.scrollY;
    f.srcdoc = html;
  }, [html]);

  return (
    <iframe
      ref={ref}
      className={className}
      title={title}
      onLoad={() => ref.current?.contentWindow?.scrollTo(0, scroll.current)}
    />
  );
}

/** Opens the browser print dialog for a print-mode book (choose "Save as PDF"). */
export function printBook(html: string): Promise<void> {
  return new Promise((resolve) => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;';
    document.body.appendChild(f);
    f.onload = async () => {
      const doc = f.contentDocument!;
      const imgs = Array.from(doc.images);
      await Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => ((i.onload = r), (i.onerror = r))))));
      await Promise.race([doc.fonts?.ready, new Promise((r) => setTimeout(r, 4000))]);
      f.contentWindow!.focus();
      f.contentWindow!.print();
      setTimeout(() => {
        f.remove();
        resolve();
      }, 1000);
    };
    f.srcdoc = html;
  });
}
