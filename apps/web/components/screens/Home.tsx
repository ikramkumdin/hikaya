'use client';
import { use, useEffect, useRef, useState } from 'react';
import { browser, createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BUILT_IN_TEMPLATES, SAMPLE_JOURNAL, bookOfTrips, type TripBook, formatRange, isDemoJournal, uid, type Journal, type PhotoRef } from '@tj/core';
import { bookCover, deleteJournal, importFile, listBooks, listJournals, newestFirst, photoUrl, saveJournal, type ImportChoice, type ImportClash } from '@/lib/db';
import { ImportDialog } from '@/components/ImportDialog';
import { useTemplates } from '@/lib/hooks';
import { useSettings } from '@/lib/settings';
import { demoPhotoSrc } from '@/lib/demo';
import { CoverThumb } from '@/components/CoverThumb';
import { Spread } from '@/components/Spread';
import { TripPlans } from '@/components/TripPlans';
import { Ic, Wave } from '@/components/Icons';
import { AddToJournalDialog, SplitTripDialog, TripDetailsDialog } from '@/components/Dialogs';
import { saveTripWish, signIn, useCloud } from '@/lib/cloud';

const SAMPLE_SRC = demoPhotoSrc();

function coverPhoto(j: Journal): PhotoRef | undefined {
  return j.coverPhoto ?? j.entries.find((e) => e.photos.length)?.photos[0];
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

export default function Home() {
  use(browser('Journals are stored in this browser (IndexedDB).'));
  const router = useRouter();
  const { name } = useSettings();
  const templates = useTemplates();
  const [journals, setJournals] = useState<Journal[] | null>(null);
  const [covers, setCovers] = useState<Record<string, Record<string, string>>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const [ask, setAsk] = useState<{ clashes: ImportClash[]; resolve: (c: ImportChoice) => void } | null>(null);
  const [books, setBooks] = useState<TripBook[]>([]);
  const [dlg, setDlg] = useState<{ kind: 'details' | 'journal' | 'split'; trip: Journal } | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [bookCovers, setBookCovers] = useState<Record<string, { photo?: PhotoRef; url?: string }>>({});
  useEffect(() => {
    if (!journals) return;
    Promise.all(books.map(async (b) => [b.id, await bookCover(b, journals)] as const)).then((pairs) => setBookCovers(Object.fromEntries(pairs)));
  }, [books, journals]);
  const reload = () => { listJournals().then(setJournals); listBooks().then(setBooks); };
  const cloud = useCloud();
  useEffect(() => {
    reload();
    // journals that arrive from your account (another device)
    window.addEventListener('hikaya:changed', reload);
    return () => window.removeEventListener('hikaya:changed', reload);
  }, []);
  useEffect(() => {
    if (!journals) return;
    Promise.all(
      journals.map(async (j) => {
        const p = coverPhoto(j);
        return [j.id, p ? { [p.id]: await photoUrl(p.ref) } : {}] as const;
      }),
    ).then((pairs) => setCovers(Object.fromEntries(pairs)));
  }, [journals]);

  async function demo() {
    const now = new Date().toISOString();
    const j: Journal = {
      ...structuredClone(SAMPLE_JOURNAL),
      id: uid('j_'),
      demo: true,
      author: name || SAMPLE_JOURNAL.author,
      createdAt: now,
      updatedAt: now,
      entries: SAMPLE_JOURNAL.entries.map((e) => ({ ...structuredClone(e), id: uid('e_') })),
    };
    await saveJournal(j);
    router.push(`/journal?id=${j.id}`);
  }

  async function onImport(f: File | undefined) {
    if (!f) return;
    try {
      const added = await importFile(f, (clashes) => new Promise<ImportChoice>((resolve) => setAsk({ clashes, resolve })));
      setAsk(null);
      if (!added.length) return;
      if (added.length === 1) router.push(`/journal?id=${added[0].id}`);
      else {
        alert(`Restored ${added.length} journals.`);
        reload();
      }
    } catch (e) {
      setAsk(null);
      alert((e as Error).message);
    }
  }

  /** a trip you took → Lifolio, as a travel experience (with its cover and a link back here) */
  async function toLifolio(j: Journal) {
    try {
      const p = coverPhoto(j);
      const blob = p ? await fetch(await photoUrl(p.ref)).then((r) => r.blob()).catch(() => undefined) : undefined;
      const wishId = await saveTripWish(j, 0, 'ETB', blob, true);
      await saveJournal({ ...j, wishId, updatedAt: new Date().toISOString() });
      reload();
    } catch (e) {
      alert(`Couldn't add it to Lifolio: ${(e as Error).message}`);
    }
  }

  async function remove(j: Journal) {
    const inBooks = books.filter((b) => b.tripIds.includes(j.id));
    if (inBooks.length && !confirm(`"${j.title}" is in your journal${inBooks.length > 1 ? 's' : ''} ${inBooks.map((b) => `"${b.title}"`).join(', ')}. Deleting the trip removes it from ${inBooks.length > 1 ? 'them' : 'it'} too.\n\nTo keep it only in the journal, cancel and choose "Show only in its journal" from the ⋮ menu.\n\nDelete it anyway?`)) return;
    if (!inBooks.length && !confirm(`Delete "${j.title}"? This removes it and its photos from this device and can't be undone.`)) return;
    await deleteJournal(j);
    reload();
  }

  const recent = journals?.find((j) => !j.hidden);
  const importInput = (
    <>
      <input ref={fileRef} type="file" accept=".json,.journal,application/json" hidden onChange={(e) => { onImport(e.target.files?.[0]); e.target.value = ''; }} />
      {ask && <ImportDialog clashes={ask.clashes} onChoose={ask.resolve} />}
    </>
  );

  if (journals && journals.length === 0) {
    return (
      <div className="wrap fade-in">
        <section className="empty-hero">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hero-logo" src="/brand/hikaya-logo.webp" alt="Hikaya: every journey has a story" />
            <div className="eyebrow">{greeting()}{name ? `, ${name}` : ''}</div>
            <p className="lead" style={{ marginTop: 10 }}>Capture the little moments: write about each day, add your photos, choose a book design and keep it as a beautiful PDF.</p>
            <div className="row" style={{ marginTop: 26 }}>
              <Link className="btn primary lg" href="/new">Create your first trip</Link>
              <button className="btn lg" onClick={demo}>Open the demo</button>
              <button className="btn ghost" onClick={() => fileRef.current?.click()}>Import</button>
              {cloud.available && !cloud.user && <button className="btn ghost" onClick={() => signIn()}>Sign in with Google</button>}
              {importInput}
            </div>
          </div>
          <div className="spread-box">
            <Spread journal={SAMPLE_JOURNAL} template={BUILT_IN_TEMPLATES[0]} photoSrc={SAMPLE_SRC} height={360} width={540} />
          </div>
        </section>
      </div>
    );
  }

  const coverUrl = (j: Journal) => { const p = coverPhoto(j); return p ? covers[j.id]?.[p.id] : undefined; };
  const days = (j: Journal) => {
    if (j.startDate && j.endDate) return Math.round((new Date(j.endDate).getTime() - new Date(j.startDate).getTime()) / 864e5) + 1;
    return new Set(j.entries.map((e) => e.date).filter(Boolean)).size || 0;
  };
  const taken = journals?.filter((j) => !j.plan) ?? [];
  const hiddenCount = journals?.filter((j) => j.hidden).length ?? 0;
  const shown = (journals?.filter((j) => showHidden || !j.hidden) ?? []).sort(newestFirst);
  const toggleHidden = async (j: Journal, hidden: boolean) => { await saveJournal({ ...j, hidden: hidden || undefined, updatedAt: new Date().toISOString() }); reload(); };

  return (
    <div className="scene scene-lib">
      <i className="art art-lib-r" aria-hidden="true" />
      <i className="art art-lib-l" aria-hidden="true" />
      <i className="art art-topo" aria-hidden="true" />
      <div className="wrap fade-in lib">
      <header className="lib-head">
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="eyebrow">{greeting()}{name ? `, ${name}` : ''}</div>
          <h1 className="display">Your trips</h1>
          <p className="lead">Every journey has a story. Capture the little moments.</p>
          <span className="accent-rule" aria-hidden="true" />
        </div>
        <Link className="btn primary lg with-ic" href="/new"><Ic n="pen" /> New trip</Link>
        {importInput}
      </header>

      {journals === null ? (
        <p className="muted">Loading your library…</p>
      ) : (
        <>
          {recent && (
            <Link href={`/journal?id=${recent.id}`} className="feature-card">
              <span className="fc-photo">
                {coverUrl(recent)
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={coverUrl(recent)} alt="" />
                  : <CoverThumb journal={recent} template={templates.find(recent.templateId)} photoSrc={covers[recent.id] ?? {}} />}
              </span>
              <span className="fc-body">
                <span className="pill">Continue where you left off · {ago(recent.updatedAt)}</span>
                <span className="fc-title">{recent.title || 'Untitled trip'}{isDemoJournal(recent) && <span className="demo-badge">Demo</span>}</span>
                <span className="fc-meta">
                  {(recent.subtitle || formatRange(recent.startDate, recent.endDate)) && <span><Ic n="calendar" size={15} /> {formatRange(recent.startDate, recent.endDate) || recent.subtitle}</span>}
                  {recent.destination && <span><Ic n="pin" size={15} /> {recent.destination}</span>}
                </span>
                <span className="fc-text">
                  {recent.entries.length
                    ? <>{recent.entries.length} {recent.entries.length === 1 ? 'memory' : 'memories'} so far. Last: <i>{recent.entries.at(-1)!.title || 'Untitled'}</i>.</>
                    : 'No memories yet. Start with the first day.'}
                </span>
                <span className="fc-btns">
                  <span className="btn primary with-ic"><Ic n="play" size={14} /> Keep writing</span>
                  <span className="btn with-ic" onClick={(e) => { e.preventDefault(); router.push(`/book?id=${recent.id}`); }}><Ic n="book" size={16} /> Open as a book</span>
                </span>
              </span>
            </Link>
          )}

          {(books.length > 0 || taken.filter((j) => !isDemoJournal(j)).length > 1) && (
            <section className="lib-sec">
              <div className="sec-head">
                <h2><Ic n="book" size={22} /> Journals</h2>
                <span className="sec-rule" />
                <Link className="sec-link" href="/journals">See all <Ic n="arrow" size={14} /></Link>
              </div>
              <div className="book-row">
                {books.map((b) => {
                  const c = bookCovers[b.id];
                  const j = { ...bookOfTrips(b, journals), coverPhoto: c?.photo };
                  return (
                    <Link key={b.id} href={`/book?book=${b.id}`} className="book-chip">
                      <CoverThumb journal={j} template={templates.find(b.templateId)} photoSrc={c?.photo && c.url ? { [c.photo.id]: c.url } : {}} />
                      <b>{b.title}</b>
                      <small>{b.tripIds.filter((id) => journals.some((t) => t.id === id)).length} trips</small>
                    </Link>
                  );
                })}
                <Link href="/journals/edit" className="book-chip new"><span className="plus-dot"><Ic n="plus" size={20} /></span><b>New journal</b><small>several trips in one book</small></Link>
              </div>
            </section>
          )}

          <TripPlans journals={journals} covers={covers} find={templates.find} onChange={reload} />

          <section className="lib-sec">
            <div className="sec-head">
              <h2><Ic n="star" size={22} /> All trips</h2>
              <span className="sec-rule" />
              {taken.length >= 2 && <Link className="sec-link" href="/journals/edit">Put trips in a journal <Ic n="arrow" size={14} /></Link>}
            </div>
            <div className="trip-grid">
              <Link href="/new" className="trip-tile new">
                <span className="plus-dot"><Ic n="plus" size={22} /></span>
                <b>New trip</b>
                <small>Start a new adventure</small>
              </Link>
              {shown.map((j) => {
                const url = coverUrl(j);
                const d = days(j);
                return (
                  <div key={j.id} className={`trip-tile ${url ? 'photo' : ''}`}>
                    <Link href={`/journal?id=${j.id}`} className="tt-link" aria-label={j.title || 'Untitled trip'}>
                      {url
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={url} alt="" loading="lazy" />
                        : <span className="tt-book"><CoverThumb journal={j} template={templates.find(j.templateId)} photoSrc={covers[j.id] ?? {}} /></span>}
                    </Link>
                    <span className="tt-title">{j.title || 'Untitled trip'}{isDemoJournal(j) && <span className="demo-badge">Demo</span>}{j.plan && <span className="demo-badge plan-badge">Planned</span>}{j.hidden && <span className="demo-badge">In journal only</span>}</span>
                    <span className="tt-chip">
                      {d > 0 ? <><Ic n="calendar" size={13} /> {d} {d === 1 ? 'day' : 'days'}{j.destination ? <> · {j.destination}</> : null}</> : <><Ic n="pin" size={13} /> {j.destination || `${j.entries.length} memories`}</>}
                    </span>
                    <TripMenu
                      onEdit={() => setDlg({ kind: 'details', trip: j })}
                      onJournal={j.plan ? undefined : () => setDlg({ kind: 'journal', trip: j })}
                      onSplit={j.entries.length > 1 && !j.plan ? () => setDlg({ kind: 'split', trip: j }) : undefined}
                      inJournals={books.filter((b) => b.tripIds.includes(j.id)).length}
                      hidden={!!j.hidden}
                      onHide={(h) => toggleHidden(j, h)}
                      onBook={() => router.push(`/book?id=${j.id}`)}
                      onDelete={() => remove(j)}
                      lifolio={cloud.user && !j.plan && !isDemoJournal(j) ? (j.wishId ? 'done' : () => toLifolio(j)) : undefined}
                    />
                  </div>
                );
              })}
            </div>
          </section>
          {hiddenCount > 0 && (
            <p className="small muted" style={{ marginTop: 14 }}>
              {hiddenCount} trip{hiddenCount === 1 ? ' is' : 's are'} shown only in {hiddenCount === 1 ? 'its journal' : 'their journals'}.{' '}
              <button className="btn ghost small" onClick={() => setShowHidden((v) => !v)}>{showHidden ? 'Hide them' : 'Show them here'}</button>
            </p>
          )}
          <p className="small muted" style={{ marginTop: 18 }}>
            Want to see how it works? <button className="btn ghost small" onClick={demo}>Add the demo trip</button>
          </p>
        </>
      )}
      </div>
      <Wave />
      {dlg?.kind === 'details' && <TripDetailsDialog trip={dlg.trip} close={() => setDlg(null)} done={reload} />}
      {dlg?.kind === 'journal' && <AddToJournalDialog trip={dlg.trip} close={() => setDlg(null)} done={reload} />}
      {dlg?.kind === 'split' && <SplitTripDialog trip={dlg.trip} close={() => setDlg(null)} />}
    </div>
  );
}

/** The ⋮ menu on a trip card. */
function TripMenu({ onBook, onDelete, lifolio, onEdit, onJournal, onSplit, inJournals, hidden, onHide }: { onBook: () => void; onDelete: () => void; lifolio?: 'done' | (() => void); onEdit: () => void; onJournal?: () => void; onSplit?: () => void; inJournals: number; hidden: boolean; onHide: (h: boolean) => void }) {
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const open = !!at;
  const setOpen = (v: boolean) => { if (!v) setAt(null); };
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node) && setAt(null);
    const away = () => setAt(null);
    document.addEventListener('pointerdown', out);
    window.addEventListener('scroll', away, { passive: true });
    return () => { document.removeEventListener('pointerdown', out); window.removeEventListener('scroll', away); };
  }, [open]);
  return (
    <div className="tt-menu" ref={box}>
      <button className="tt-dots" aria-label="More" aria-expanded={open} onClick={(e) => {
        if (open) return setAt(null);
        // shown over the page (not inside the card), and kept on screen
        const r = e.currentTarget.getBoundingClientRect();
        setAt({ top: Math.min(r.bottom + 6, window.innerHeight - 300), left: Math.max(8, Math.min(r.right - 236, window.innerWidth - 244)) });
      }}><Ic n="dots" size={16} /></button>
      {at && createPortal(
        <div className="tt-pop" role="menu" ref={pop} style={{ position: 'fixed', top: at.top, left: at.left, right: 'auto' }}>
          <button role="menuitem" onClick={() => { setOpen(false); onEdit(); }}><Ic n="pen" size={15} /> Edit details</button>
          {onJournal && <button role="menuitem" onClick={() => { setOpen(false); onJournal(); }}><Ic n="book" size={15} /> {inJournals ? `In ${inJournals} journal${inJournals > 1 ? 's' : ''}: change…` : 'Add to a journal…'}</button>}
          {inJournals > 0 && <button role="menuitem" onClick={() => { setOpen(false); onHide(!hidden); }}><Ic n="eye" size={15} /> {hidden ? 'Show in Trips again' : 'Show only in its journal'}</button>}
          {onSplit && <button role="menuitem" onClick={() => { setOpen(false); onSplit(); }}><Ic n="star" size={15} /> Turn into a journal…</button>}
          <button role="menuitem" onClick={() => { setOpen(false); onBook(); }}><Ic n="book" size={15} /> Open as a book</button>
          {lifolio === 'done' && <span className="tt-done"><Ic n="check" size={15} /> In Lifolio</span>}
          {typeof lifolio === 'function' && <button role="menuitem" onClick={() => { setOpen(false); lifolio(); }}><Ic n="plus" size={15} /> Add to Lifolio</button>}
          <button role="menuitem" className="danger" onClick={() => { setOpen(false); onDelete(); }}>Delete trip</button>
        </div>,
        document.body,
      )}
    </div>
  );
}
