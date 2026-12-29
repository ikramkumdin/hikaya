'use client';
import { use, useEffect, useState } from 'react';
import { browser } from 'react-dom';
import Link from 'next/link';
import { bookOfTrips, formatRange, type Journal, type TripBook } from '@tj/core';
import { bookCover, deleteBook, listBooks, listJournals } from '@/lib/db';
import { useTemplates } from '@/lib/hooks';
import { CoverThumb } from '@/components/CoverThumb';
import { JournalDetailsDialog, MergeJournalDialog } from '@/components/Dialogs';

/** Your journals: each is several trips in one book. */
export default function Journals() {
  use(browser('Your journals are stored in this browser.'));
  const templates = useTemplates();
  const [books, setBooks] = useState<{ b: TripBook; j: Journal; trips: number; list: Journal[] }[] | null>(null);
  const [dlg, setDlg] = useState<{ kind: 'details' | 'merge'; b: TripBook; list: Journal[] } | null>(null);
  const [tick, setTick] = useState(0);
  const [covers, setCovers] = useState<Record<string, Record<string, string>>>({});
  useEffect(() => {
    const load = async () => {
      const [bs, trips] = await Promise.all([listBooks(), listJournals()]);
      const out = bs.map((b) => {
        const list = b.tripIds.map((id) => trips.find((t) => t.id === id)).filter((t): t is Journal => !!t);
        return { b, j: bookOfTrips(b, trips), trips: list.length, list };
      });
      setBooks(out);
      const pairs = await Promise.all(out.map(async (o) => {
        const c = await bookCover(o.b, trips);
        o.j = { ...o.j, coverPhoto: c.photo };
        return [o.b.id, c.photo && c.url ? { [c.photo.id]: c.url } : {}] as const;
      }));
      setBooks([...out]);
      setCovers(Object.fromEntries(pairs));
    };
    load();
    window.addEventListener('hikaya:changed', load);
    return () => window.removeEventListener('hikaya:changed', load);
  }, [tick]);
  if (!books) return <div className="wrap muted">Loading your journals…</div>;
  return (
    <div className="wrap fade-in">
      <header className="lib-head">
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="eyebrow">Several trips, one book</div>
          <h1 className="display">Your journals</h1>
          <p className="lead">A trip is one journey: its days and memories. A journal holds many trips, like a whole year or a month.</p>
        </div>
        <Link className="btn primary lg" href="/journals/edit">＋ New journal</Link>
      </header>
      {!books.length && <p className="muted">No journals yet. Make one from your trips, for example “Ethiopia 2026”.</p>}
      <div className="masonry">
        {books.map(({ b, j, trips, list }) => (
          <div key={b.id}>
            <Link href={`/book?book=${b.id}`} className="jcard"><CoverThumb journal={j} template={templates.find(b.templateId)} photoSrc={covers[b.id] ?? {}} /></Link>
            <div className="jcard">
              <div className="meta">
                <Link href={`/book?book=${b.id}`} className="h3" style={{ textDecoration: 'none' }}>{b.title}</Link>
                <span className="tiny">{trips} trip{trips === 1 ? '' : 's'} · {j.entries.filter((e) => !e.id.startsWith('ch_')).length} memories{j.startDate ? ` · ${formatRange(j.startDate, j.endDate)}` : ''}</span>
                <span className="j-actions">
                  <button className="lifolio-add" onClick={() => setDlg({ kind: 'details', b, list })}>Edit details</button>
                  <Link href={`/journals/edit?id=${b.id}`} className="lifolio-add" style={{ textDecoration: 'none' }}>Add or remove trips</Link>
                  <button className="lifolio-add" onClick={() => setDlg({ kind: 'merge', b, list })}>Make it one trip</button>
                  <button className="lifolio-add" style={{ color: 'var(--danger)' }} onClick={async () => { if (confirm(`Delete the journal "${b.title}"? Its trips stay.`)) { await deleteBook(b.id); setTick((t) => t + 1); } }}>Delete</button>
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
      {dlg?.kind === 'details' && <JournalDetailsDialog book={dlg.b} trips={dlg.list} close={() => setDlg(null)} done={() => setTick((t) => t + 1)} />}
      {dlg?.kind === 'merge' && <MergeJournalDialog book={dlg.b} trips={dlg.list} close={() => setDlg(null)} />}
    </div>
  );
}
