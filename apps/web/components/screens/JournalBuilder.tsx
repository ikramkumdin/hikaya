'use client';
import { use, useEffect, useMemo, useState } from 'react';
import { browser } from 'react-dom';
import { useRouter } from 'next/navigation';
import { formatRange, isDemoJournal, uid, type Journal, type TripBook } from '@tj/core';
import { deleteBook, getBook, listJournals, photoUrl, saveBook, saveJournal } from '@/lib/db';
import { useTemplates } from '@/lib/hooks';
import { useSettings } from '@/lib/settings';
import { CoverThumb } from '@/components/CoverThumb';

const yearOf = (j: Journal) => (j.startDate ?? j.createdAt).slice(0, 4);

/** Make or change a journal: pick the trips that go in it (a year, a month, a season). The trips stay as they are. */
export default function JournalBuilder() {
  use(browser('Your trips are stored in this browser.'));
  const router = useRouter();
  const templates = useTemplates();
  const { name } = useSettings();
  const params = useMemo(() => new URLSearchParams(location.search), []);
  const editId = params.get('id');
  const [old, setOld] = useState<TripBook | null | undefined>(editId ? undefined : null);
  const [trips, setTrips] = useState<Journal[] | null>(null);
  const [covers, setCovers] = useState<Record<string, Record<string, string>>>({});
  const [picked, setPicked] = useState<string[]>(() => params.get('ids')?.split(',').filter(Boolean) ?? []);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [chapters, setChapters] = useState(true);
  const [order, setOrder] = useState<TripBook['order']>('date');
  const [busy, setBusy] = useState(false);
  const [onlyHere, setOnlyHere] = useState(false);

  useEffect(() => {
    listJournals().then(async (js) => {
      const list = js.filter((j) => !j.plan && !isDemoJournal(j)).sort((a, b) => (b.startDate ?? b.createdAt).localeCompare(a.startDate ?? a.createdAt));
      setTrips(list);
      const pairs = await Promise.all(list.map(async (j) => {
        const p = j.coverPhoto ?? j.entries.find((e) => e.photos.length)?.photos[0];
        return [j.id, p ? { [p.id]: await photoUrl(p.ref) } : {}] as const;
      }));
      setCovers(Object.fromEntries(pairs));
    });
    if (editId) getBook(editId).then((b) => {
      setOld(b ?? null);
      if (b) { setPicked(b.tripIds); setTitle(b.title); setSubtitle(b.subtitle ?? ''); setTemplateId(b.templateId); setChapters(b.chapterPages); setOrder(b.order); }
    });
  }, [editId]);

  const chosen = useMemo(() => picked.map((id) => trips?.find((t) => t.id === id)).filter((t): t is Journal => !!t), [trips, picked]);
  const years = useMemo(() => {
    const by = new Map<string, Journal[]>();
    for (const t of trips ?? []) by.set(yearOf(t), [...(by.get(yearOf(t)) ?? []), t]);
    return [...by.entries()].filter(([, ts]) => ts.length > 1).sort((a, b) => b[0].localeCompare(a[0]));
  }, [trips]);
  const ys = [...new Set(chosen.map(yearOf))];
  const suggested = chosen.length ? `${[...new Set(chosen.map((j) => j.destination).filter(Boolean))].length > 2 ? 'My trips' : [...new Set(chosen.map((j) => j.destination).filter(Boolean))].join(' & ') || 'My trips'} ${ys.length === 1 ? ys[0] : ''}`.trim() : '';
  const memories = chosen.reduce((n, j) => n + j.entries.length, 0);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function save() {
    if (!chosen.length) return;
    setBusy(true);
    const now = new Date().toISOString();
    const b: TripBook = {
      ...(old ?? {}),
      id: old?.id ?? uid('b_'),
      title: title.trim() || suggested || 'My trips',
      subtitle: subtitle.trim() || undefined,
      author: old?.author ?? (name || undefined),
      templateId: templateId || old?.templateId || chosen[0].templateId,
      tripIds: chosen.map((t) => t.id),
      order,
      chapterPages: chapters,
      createdAt: old?.createdAt ?? now,
      updatedAt: now,
    };
    await saveBook(b);
    // keep these trips out of the list of trips: they show only inside the journal
    if (onlyHere) for (const t of chosen) if (!t.hidden) await saveJournal({ ...t, hidden: true, updatedAt: now });
    router.push(`/book?book=${b.id}`);
  }
  async function remove() {
    if (!old || !confirm(`Delete the journal "${old.title}"? Its trips stay in your library.`)) return;
    await deleteBook(old.id);
    router.push('/journals');
  }

  if (!trips || old === undefined) return <div className="wrap muted">Loading your trips…</div>;
  return (
    <div className="wrap fade-in combine">
      <div className="eyebrow">A journal is several trips in one book</div>
      <h1 className="display">{old ? 'Edit journal' : 'New journal'}</h1>
      <p className="lead">Pick the trips that belong together, like every trip of a year or a month. Each trip becomes a chapter. The trips stay as they are, and changes you make to them show up here.</p>

      {!old && years.length > 0 && (
        <div className="map-chips" style={{ margin: '18px 0 0' }}>
          {years.map(([y, ts]) => (
            <button key={y} className="chip-btn" onClick={() => { setPicked(ts.map((t) => t.id)); setTitle(''); }}>📔 All of {y} <small>{ts.length} trips</small></button>
          ))}
        </div>
      )}

      <div className="combine-grid">
        {trips.map((j) => {
          const on = picked.includes(j.id);
          return (
            <button key={j.id} type="button" className={`combine-pick ${on ? 'on' : ''}`} onClick={() => toggle(j.id)} aria-pressed={on}>
              <span className="combine-check" aria-hidden="true">{on ? picked.indexOf(j.id) + 1 : ''}</span>
              <CoverThumb journal={j} template={templates.find(j.templateId)} photoSrc={covers[j.id] ?? {}} />
              <b>{j.title || 'Untitled trip'}</b>
              <small>{[j.destination, formatRange(j.startDate, j.endDate)].filter(Boolean).join(' · ') || `${j.entries.length} memories`}</small>
            </button>
          );
        })}
        {!trips.length && <p className="muted">No trips yet. Write a trip first, then put it in a journal.</p>}
      </div>

      <section className="combine-form">
        <div className="grid2">
          <div><span className="label">Journal title</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={suggested || 'Ethiopia 2026'} /></div>
          <div><span className="label">Subtitle (optional)</span><input className="input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="A year of weekends away" /></div>
        </div>
        <span className="label">Book design</span>
        <select className="input" value={templateId || chosen[0]?.templateId || ''} onChange={(e) => setTemplateId(e.target.value)}>
          {templates.all.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <label className="plan-toggle" style={{ marginTop: 14 }}>
          <input type="checkbox" checked={order === 'date'} onChange={(e) => setOrder(e.target.checked ? 'date' : 'custom')} />
          <span><b>Oldest trip first</b><small>Off: the trips go in the order you picked them (the numbers).</small></span>
        </label>
        <label className="plan-toggle" style={{ marginTop: 10 }}>
          <input type="checkbox" checked={chapters} onChange={(e) => setChapters(e.target.checked)} />
          <span><b>A title page for each trip</b><small>Its cover photo, name, place and dates before its memories.</small></span>
        </label>
        <label className="plan-toggle" style={{ marginTop: 10 }}>
          <input type="checkbox" checked={onlyHere} onChange={(e) => setOnlyHere(e.target.checked)} />
          <span><b>Show these trips only in this journal</b><small>They leave the Trips page but stay in the journal (and on the map). Turn it back from a trip&apos;s ⋮ menu.</small></span>
        </label>
        <div className="row" style={{ marginTop: 18, alignItems: 'center' }}>
          <span className="small muted">{!chosen.length ? 'Pick the trips for this journal.' : `${chosen.length} trip${chosen.length === 1 ? '' : 's'} · ${memories} memories`}</span>
          <span className="spacer" />
          {old && <button className="btn ghost" style={{ color: 'var(--danger)' }} onClick={remove}>Delete journal</button>}
          <button className="btn ghost" onClick={() => router.back()}>Cancel</button>
          <button className="btn primary" disabled={!chosen.length || busy} onClick={save}>{busy ? 'Saving…' : old ? 'Save journal' : 'Make the journal'}</button>
        </div>
      </section>
    </div>
  );
}
