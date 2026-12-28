'use client';
import { use, useEffect, useState } from 'react';
import { browser } from 'react-dom';
import Link from 'next/link';
import { bookOfTrips, formatRange, type Journal, type TripBook } from '@tj/core';
import { listBooks, listJournals, photoUrl } from '@/lib/db';
import { useTemplates } from '@/lib/hooks';
import { CoverThumb } from '@/components/CoverThumb';

/** Your journals: each is several trips in one book. */
export default function Journals() {
  use(browser('Your journals are stored in this browser.'));
  const templates = useTemplates();
  const [books, setBooks] = useState<{ b: TripBook; j: Journal; trips: number }[] | null>(null);
  const [covers, setCovers] = useState<Record<string, Record<string, string>>>({});
  useEffect(() => {
    const load = async () => {
      const [bs, trips] = await Promise.all([listBooks(), listJournals()]);
      const out = bs.map((b) => ({ b, j: bookOfTrips(b, trips), trips: b.tripIds.filter((id) => trips.some((t) => t.id === id)).length }));
      setBooks(out);
      const pairs = await Promise.all(out.map(async ({ j }) => [j.id, j.coverPhoto ? { [j.coverPhoto.id]: await photoUrl(j.coverPhoto.ref) } : {}] as const));
      setCovers(Object.fromEntries(pairs));
    };
    load();
    window.addEventListener('hikaya:changed', load);
    return () => window.removeEventListener('hikaya:changed', load);
  }, []);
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
        {books.map(({ b, j, trips }) => (
          <div key={b.id}>
            <Link href={`/book?book=${b.id}`} className="jcard"><CoverThumb journal={j} template={templates.find(b.templateId)} photoSrc={covers[b.id] ?? {}} /></Link>
            <div className="jcard">
              <div className="meta">
                <Link href={`/book?book=${b.id}`} className="h3" style={{ textDecoration: 'none' }}>{b.title}</Link>
                <span className="tiny">{trips} trip{trips === 1 ? '' : 's'} · {j.entries.filter((e) => !e.id.startsWith('ch_')).length} memories{j.startDate ? ` · ${formatRange(j.startDate, j.endDate)}` : ''}</span>
                <Link href={`/journals/edit?id=${b.id}`} className="lifolio-add" style={{ textDecoration: 'none' }}>Edit trips</Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
