'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { allPhotos, combineJournals, formatRange, isTitlePage, splitTrip, suggestBreaks, uid, type Journal, type PhotoRef, type TripBook } from '@tj/core';
import { addPhoto, deleteBook, deleteJournal, listBooks, photoUrls, saveBook, saveJournal } from '@/lib/db';
import { Ic } from '@/components/Icons';

function Modal({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [close]);
  return createPortal(
    <div className="modal-back" onClick={close}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-top"><h2 className="h3" style={{ margin: 0 }}>{title}</h2><button className="icon-btn" aria-label="Close" onClick={close}>✕</button></div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Pick a cover from photos already in the trip(s), or add a new one. */
function CoverPicker({ photos, value, onPick }: { photos: PhotoRef[]; value?: PhotoRef; onPick: (p?: PhotoRef) => void }) {
  const [src, setSrc] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const list = useMemo(() => {
    const seen = new Set<string>();
    return [...(value ? [value] : []), ...photos].filter((p) => !seen.has(p.ref) && seen.add(p.ref)).slice(0, 40);
  }, [photos, value]);
  useEffect(() => { photoUrls(list).then(setSrc); }, [list]);
  return (
    <div className="cover-pick">
      {list.map((p) => (
        <button key={p.ref} type="button" className={value?.ref === p.ref ? 'on' : ''} onClick={() => onPick(p)} aria-label="Use as cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {src[p.id] ? <img src={src[p.id]} alt="" /> : <span />}
        </button>
      ))}
      <button type="button" className="add" disabled={busy} onClick={() => file.current?.click()}><Ic n="plus" size={20} /><small>{busy ? 'Adding…' : 'New photo'}</small></button>
      <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0]; if (!f) return;
        setBusy(true);
        try { onPick(await addPhoto(f)); } catch (err) { alert(`Couldn't read that photo (${(err as Error).message}).`); } finally { setBusy(false); }
      }} />
    </div>
  );
}

/* ── a trip: name, subtitle, place, dates, cover ── */
export function TripDetailsDialog({ trip, close, done }: { trip: Journal; close: () => void; done: () => void }) {
  const [t, setT] = useState(trip);
  const set = <K extends keyof Journal>(k: K, v: Journal[K]) => setT((x) => ({ ...x, [k]: v }));
  return (
    <Modal title="Trip details" close={close}>
      <div><span className="label">Name</span><input className="input" value={t.title} onChange={(e) => set('title', e.target.value)} /></div>
      <div><span className="label">Subtitle</span><input className="input" value={t.subtitle ?? ''} onChange={(e) => set('subtitle', e.target.value || undefined)} placeholder="Three days in the south" /></div>
      <div><span className="label">Place</span><input className="input" value={t.destination ?? ''} onChange={(e) => set('destination', e.target.value || undefined)} placeholder="Omo Valley" /></div>
      <div className="grid2">
        <div><span className="label">From</span><input className="input" type="date" value={t.startDate ?? ''} onChange={(e) => set('startDate', e.target.value || undefined)} /></div>
        <div><span className="label">To</span><input className="input" type="date" value={t.endDate ?? ''} min={t.startDate} onChange={(e) => set('endDate', e.target.value || undefined)} /></div>
      </div>
      <div><span className="label">Cover</span><CoverPicker photos={allPhotos(t)} value={t.coverPhoto} onPick={(p) => set('coverPhoto', p)} /></div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={close}>Cancel</button>
        <span className="spacer" />
        <button className="btn primary" onClick={async () => { await saveJournal({ ...t, title: t.title.trim() || 'Untitled trip', updatedAt: new Date().toISOString() }); done(); close(); }}>Save</button>
      </div>
    </Modal>
  );
}

/* ── a journal: name, subtitle, author, dedication, cover ── */
export function JournalDetailsDialog({ book, trips, close, done }: { book: TripBook; trips: Journal[]; close: () => void; done: () => void }) {
  const [b, setB] = useState(book);
  const set = <K extends keyof TripBook>(k: K, v: TripBook[K]) => setB((x) => ({ ...x, [k]: v }));
  const photos = useMemo(() => trips.flatMap((t) => [t.coverPhoto, ...t.entries.flatMap((e) => e.photos)]).filter((p): p is PhotoRef => !!p), [trips]);
  return (
    <Modal title="Journal details" close={close}>
      <div><span className="label">Name</span><input className="input" value={b.title} onChange={(e) => set('title', e.target.value)} /></div>
      <div><span className="label">Subtitle</span><input className="input" value={b.subtitle ?? ''} onChange={(e) => set('subtitle', e.target.value || undefined)} placeholder="A year of weekends away" /></div>
      <div className="grid2">
        <div><span className="label">Author</span><input className="input" value={b.author ?? ''} onChange={(e) => set('author', e.target.value || undefined)} /></div>
        <div><span className="label">Order</span><select className="input" value={b.order} onChange={(e) => set('order', e.target.value as TripBook['order'])}><option value="date">Oldest trip first</option><option value="custom">The order I picked</option></select></div>
      </div>
      <div><span className="label">Dedication</span><input className="input" value={b.dedication ?? ''} onChange={(e) => set('dedication', e.target.value || undefined)} placeholder="For everyone who came along" /></div>
      <label className="plan-toggle"><input type="checkbox" checked={b.chapterPages} onChange={(e) => set('chapterPages', e.target.checked)} /><span><b>A title page for each trip</b></span></label>
      <div>
        <span className="label">Cover</span>
        <CoverPicker photos={photos} value={b.coverPhoto} onPick={(p) => set('coverPhoto', p)} />
        {b.coverPhoto && <button className="btn ghost small" onClick={() => set('coverPhoto', undefined)}>Use the first trip&apos;s cover</button>}
      </div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={close}>Cancel</button>
        <span className="spacer" />
        <button className="btn primary" onClick={async () => { await saveBook({ ...b, title: b.title.trim() || 'My trips', updatedAt: new Date().toISOString() }); done(); close(); }}>Save</button>
      </div>
    </Modal>
  );
}

/* ── put a trip in journals ── */
export function AddToJournalDialog({ trip, close, done }: { trip: Journal; close: () => void; done: () => void }) {
  const router = useRouter();
  const [books, setBooks] = useState<TripBook[] | null>(null);
  const [inIt, setInIt] = useState<Set<string>>(new Set());
  useEffect(() => { listBooks().then((bs) => { setBooks(bs); setInIt(new Set(bs.filter((b) => b.tripIds.includes(trip.id)).map((b) => b.id))); }); }, [trip.id]);
  async function save() {
    for (const b of books ?? []) {
      const was = b.tripIds.includes(trip.id), now = inIt.has(b.id);
      if (was !== now) await saveBook({ ...b, tripIds: now ? [...b.tripIds, trip.id] : b.tripIds.filter((x) => x !== trip.id), updatedAt: new Date().toISOString() });
    }
    done(); close();
  }
  return (
    <Modal title={`Put “${trip.title || 'this trip'}” in a journal`} close={close}>
      {books === null ? <p className="muted">Loading…</p> : (
        <ul className="pick-list">
          {books.map((b) => (
            <li key={b.id}>
              <label className="plan-toggle">
                <input type="checkbox" checked={inIt.has(b.id)} onChange={(e) => setInIt((s) => { const n = new Set(s); if (e.target.checked) n.add(b.id); else n.delete(b.id); return n; })} />
                <span><b>{b.title}</b><small>{b.tripIds.length} trips</small></span>
              </label>
            </li>
          ))}
          {!books.length && <li className="muted small">No journals yet.</li>}
        </ul>
      )}
      <button className="btn ghost with-ic" onClick={() => router.push(`/journals/edit?ids=${trip.id}`)}><Ic n="plus" size={16} /> New journal with this trip</button>
      <div className="modal-actions">
        <button className="btn ghost" onClick={close}>Cancel</button>
        <span className="spacer" />
        <button className="btn primary" onClick={save}>Save</button>
      </div>
    </Modal>
  );
}

/* ── a trip → a journal of several trips ── */
export function SplitTripDialog({ trip, close }: { trip: Journal; close: () => void }) {
  const router = useRouter();
  const [breaks, setBreaks] = useState<number[]>(() => suggestBreaks(trip));
  const [names, setNames] = useState<Record<number, string>>({});
  const [title, setTitle] = useState(trip.title);
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const starts = [0, ...breaks].sort((a, b) => a - b);
  const preview = useMemo(() => splitTrip(trip, breaks), [trip, breaks]);
  const toggle = (i: number) => setBreaks((b) => (b.includes(i) ? b.filter((x) => x !== i) : [...b, i].sort((x, y) => x - y)));
  const [step, setStep] = useState('');
  async function make() {
    if (starts.length < 2) return;
    setBusy(true);
    let where = 'saving the new trips';
    try {
      const parts = splitTrip(trip, breaks, starts.map((s) => names[s] ?? ''));
      for (const [k, p] of parts.entries()) { setStep(`Saving trip ${k + 1} of ${parts.length}…`); await saveJournal(p); }
      where = 'making the journal';
      setStep('Making the journal…');
      const now = new Date().toISOString();
      const book: TripBook = JSON.parse(JSON.stringify({ id: uid('b_'), title: title.trim() || trip.title, subtitle: trip.subtitle, author: trip.author, coverPhoto: trip.coverPhoto, dedication: trip.dedication, templateId: trip.templateId, tripIds: parts.map((p) => p.id), order: 'custom', chapterPages: true, createdAt: now, updatedAt: now }));
      await saveBook(book);
      if (!keep) { where = 'removing the old trip'; setStep('Removing the old trip…'); await deleteJournal(trip); }
      setStep('Opening the journal…');
      router.push(`/book?book=${book.id}`);
    } catch (e) {
      setBusy(false);
      setStep('');
      alert(`Something went wrong while ${where}: ${(e as Error).message || e}.\n\nNothing is lost: the new trips that were saved are in your library, and the old trip is still there. Refresh the page and try again, or make the journal from the Journals tab.`);
    }
  }
  return (
    <Modal title="Turn this trip into a journal" close={close} wide>
      <p className="small muted" style={{ margin: 0 }}>Choose where each trip starts (✂). Hikaya suggests a cut at each title page and where days pass between memories. Each part becomes its own trip, and together they make a journal.</p>
      <div><span className="label">Journal name</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      <ol className="split-list">
        {trip.entries.map((e, i) => {
          const start = starts.includes(i);
          const k = starts.indexOf(i);
          return (
            <li key={e.id} className={start ? 'start' : ''}>
              {i > 0 && <button type="button" className={`cut ${start ? 'on' : ''}`} onClick={() => toggle(i)} aria-pressed={start}>✂ {start ? 'New trip starts here' : 'Start a new trip here'}</button>}
              {start && <input className="input part-name" value={names[i] ?? preview[k]?.title ?? ''} onChange={(ev) => setNames((n) => ({ ...n, [i]: ev.target.value }))} aria-label={`Name of trip ${k + 1}`} />}
              <span className="split-entry">
                <b>{e.title || 'Untitled memory'}{isTitlePage(e) && <span className="demo-badge">Title page</span>}</b>
                <small>{[e.date, e.location].filter(Boolean).join(' · ')}</small>
              </span>
            </li>
          );
        })}
      </ol>
      <label className="plan-toggle"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /><span><b>Keep the original trip too</b><small>Off: it&apos;s replaced by the new trips.</small></span></label>
      <div className="modal-actions">
        <span className="small muted">{step || `${starts.length} trip${starts.length === 1 ? '' : 's'}`}</span>
        <span className="spacer" />
        <button className="btn ghost" onClick={close}>Cancel</button>
        <button className="btn primary" disabled={starts.length < 2 || busy} onClick={make}>{busy ? 'Making…' : 'Make the journal'}</button>
      </div>
    </Modal>
  );
}

/* ── a journal → one trip ── */
export function MergeJournalDialog({ book, trips, close }: { book: TripBook; trips: Journal[]; close: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState(book.title);
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  async function make() {
    setBusy(true);
    const j = combineJournals(trips, { title: title.trim() || book.title, subtitle: book.subtitle, author: book.author, templateId: book.templateId, chapterPages: book.chapterPages, keepOrder: book.order === 'custom' });
    await saveJournal({ ...j, coverPhoto: book.coverPhoto ?? j.coverPhoto, dedication: book.dedication });
    if (remove) {
      await deleteBook(book.id);
      for (const t of trips) await deleteJournal(t);
    }
    router.push(`/journal?id=${j.id}`);
  }
  return (
    <Modal title="Make this journal one trip" close={close}>
      <p className="small muted" style={{ margin: 0 }}>All {trips.length} trips go into a single trip, in the journal&apos;s order{book.chapterPages ? ', each with its title page' : ''}. {trips.reduce((n, t) => n + t.entries.length, 0)} memories, {formatRange(trips.map((t) => t.startDate).filter(Boolean).sort()[0], trips.map((t) => t.endDate || t.startDate).filter(Boolean).sort().at(-1))}.</p>
      <div><span className="label">Trip name</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      <label className="plan-toggle"><input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} /><span><b>Remove the separate trips and this journal</b><small>Off: they stay, and the one trip is a copy.</small></span></label>
      <div className="modal-actions">
        <button className="btn ghost" onClick={close}>Cancel</button>
        <span className="spacer" />
        <button className="btn primary" disabled={busy || !trips.length} onClick={make}>{busy ? 'Making…' : 'Make one trip'}</button>
      </div>
    </Modal>
  );
}
