'use client';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ImportChoice, ImportClash } from '@/lib/db';

function when(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unknown';
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Asked when an imported file holds journals that are already in the library. "Keep both" is the
 * default (Enter), Escape cancels, and Replace is never the default because it can lose newer work.
 */
export function ImportDialog({ clashes, onChoose }: { clashes: ImportClash[]; onChoose: (c: ImportChoice) => void }) {
  const keepRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    keepRef.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onChoose('cancel');
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onChoose]);
  const one = clashes.length === 1;
  const newerHere = clashes.filter((c) => c.mine > c.theirs).length;

  // rendered on <body>: an animated parent (transform) would otherwise trap a fixed overlay
  return createPortal(
    <div className="modal-back" onClick={() => onChoose('cancel')}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="imp-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="imp-title" className="h3" style={{ margin: 0 }}>
          {one ? 'This journal is already in your library' : `${clashes.length} of these journals are already in your library`}
        </h2>
        <ul className="clash-list">
          {clashes.slice(0, 6).map((c, i) => (
            <li key={i}>
              <b>{c.title}</b>
              <span className="clash-dates">On this device: edited {when(c.mine)} · In the file: edited {when(c.theirs)}</span>
              {c.mine > c.theirs && <span className="clash-warn">Your copy here is newer than the file.</span>}
            </li>
          ))}
          {clashes.length > 6 && <li className="tiny">…and {clashes.length - 6} more</li>}
        </ul>
        <p className="small muted" style={{ margin: 0 }}>
          <b>Keep both</b> adds the file&apos;s version as a separate journal labelled &quot;(copy)&quot;. <b>Replace</b> swaps your version for the file&apos;s
          {newerHere ? ', and the newer changes on this device would be lost' : ''}.
        </p>
        <div className="modal-actions">
          <button className="btn ghost" onClick={() => onChoose('cancel')}>Cancel</button>
          <span className="spacer" />
          <button className="btn danger-outline" onClick={() => onChoose('replace')}>Replace mine</button>
          <button ref={keepRef} className="btn primary" onClick={() => onChoose('copy')}>Keep both</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
