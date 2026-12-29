'use client';
import { use, useEffect, useMemo, useState } from 'react';
import { browser } from 'react-dom';
import { useRouter } from 'next/navigation';
import { formatRange, isDemoJournal, uid, type Journal, type TripBook } from '@tj/core';
import { deleteBook, getBook, listJournals, photoUrl, saveBook, saveJournal } from '@/lib/db';
import { useTemplates } from '@/lib/hooks';
import { useSettings } from '@/lib/settings';
import Link from 'next/link';
import { Ic } from '@/components/Icons';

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
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<string[]>(() => params.get('ids')?.split(',').filter(Boolean) ?? []);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [chapters, setChapters] = useState(true);
  const [order, setOrder] = useState<TripBook['order']>('date');
  const [busy, setBusy] = useState(false);
  const [onlyHere, setOnlyHere] = useState(false);
  const [year, setYear] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    listJournals().then(async (js) => {
      const list = js.filter((j) => !j.plan && !isDemoJournal(j)).sort((a, b) => (b.startDate ?? b.createdAt).localeCompare(a.startDate ?? a.createdAt));
      setTrips(list);
      const pairs = await Promise.all(list.map(async (j) => {
        const p = j.coverPhoto ?? j.entries.find((e) => e.photos.length)?.photos[0];
        return [j.id, p ? await photoUrl(p.ref) : ''] as const;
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
    return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [trips]);
  const ys = [...new Set(chosen.map(yearOf))];
  const suggested = chosen.length ? `${[...new Set(chosen.map((j) => j.destination).filter(Boolean))].length > 2 ? 'My trips' : [...new Set(chosen.map((j) => j.destination).filter(Boolean))].join(' & ') || 'My trips'} ${ys.length === 1 ? ys[0] : ''}`.trim() : '';
  const memories = chosen.reduce((n, j) => n + j.entries.length, 0);
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    return (trips ?? []).filter((t) => (!year || yearOf(t) === year)
      && (!words || [t.title, t.destination, ...t.entries.map((e) => e.location)].join(' ').toLowerCase().includes(words)));
  }, [trips, year, q]);
  const placeOf = (j: Journal) => j.destination || j.entries.find((e) => e.location)?.location || '';
  const allShownOn = shown.length > 0 && shown.every((t) => picked.includes(t.id));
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
    <div className="combine-page fade-in">
      <header className="jb-hero">
        <div className="jb-hero-art" aria-hidden="true" />
        <svg className="jb-hero-wave" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 80 V60 C 420 70, 820 0, 1140 18 S 1440 60, 1440 60 V80z" fill="var(--ivory)" />
          <path d="M700 52 C 900 20, 1040 8, 1140 18 S 1380 50, 1440 60" fill="none" stroke="#D9A75B" strokeWidth="2" opacity=".7" />
        </svg>
        <div className="jb-hero-text">
          <button className="jb-back" onClick={() => router.back()}><Ic n="back" size={16} /> Back</button>
          <div className="jb-eyebrow">A journal is several trips in one book</div>
          <h1>{old ? 'Edit Journal' : 'New Journal'}</h1>
          <p>Pick the trips that belong together, like every trip of a year or a month. Each trip becomes a chapter. The trips stay as they are, and changes you make to them show up here.</p>
        </div>
      </header>

      <div className="jb-body">
        <div className="jb-filters">
          <label className="jb-year">
            <Ic n="grid" size={17} />
            <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="Which year">
              <option value="">All years</option>
              {years.map(([y]) => <option key={y} value={y}>All of {y}</option>)}
            </select>
            <Ic n="chevron" size={14} className="jb-year-chev" />
          </label>
          <button className="jb-chip" disabled={!shown.length} onClick={() => setPicked((p) => allShownOn ? p.filter((id) => !shown.some((t) => t.id === id)) : [...p, ...shown.map((t) => t.id).filter((id) => !p.includes(id))])}>
            <Ic n="check" size={16} /> {allShownOn ? 'Unpick these' : year ? `Pick all of ${year}` : 'Pick all'}
          </button>
          <span className="jb-sep" />
          <label className="jb-search"><Ic n="search" size={17} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search trips…" /></label>
        </div>

        <div className="jb-grid">
          {shown.map((j) => {
            const on = picked.includes(j.id);
            const place = placeOf(j);
            return (
              <div key={j.id} className={`jb-card ${on ? 'on' : ''}`}>
                <button type="button" className="jb-pick" onClick={() => toggle(j.id)} aria-pressed={on} aria-label={`${on ? 'Take out' : 'Put in'} ${j.title || 'Untitled trip'}`}>
                  <span className="jb-photo">{covers[j.id] ? <img src={covers[j.id]} alt="" /> : <Ic n="mountain" size={34} />}</span>
                  <span className="jb-check" aria-hidden="true">{on ? picked.indexOf(j.id) + 1 : ''}</span>
                  <span className="jb-info">
                    <b>{j.title || 'Untitled trip'}</b>
                    {place && <small><Ic n="pin" size={14} /> {place}</small>}
                    <small><Ic n="calendar" size={14} /> {formatRange(j.startDate, j.endDate) || `${j.entries.length} memories`}</small>
                  </span>
                </button>
                <Link className="jb-open" href={`/journal?id=${j.id}`} aria-label={`Open ${j.title || 'this trip'}`} title="Open this trip"><Ic n="dots" size={16} /></Link>
              </div>
            );
          })}
          {!trips.length && <p className="muted">No trips yet. Write a trip first, then put it in a journal.</p>}
          {!!trips.length && !shown.length && <p className="muted">No trips match.</p>}
          <aside className="jb-motto" aria-hidden="true">
            <span className="jb-motto-ic"><Ic n="compass" size={34} /></span>
            <span>Turn your travels<br />into lasting memories.</span>
          </aside>
        </div>

      <section className="combine-form jb-form">
        <h2 className="jb-form-h">{chosen.length ? `Your journal · ${chosen.length} trip${chosen.length === 1 ? '' : 's'}` : 'Your journal'}</h2>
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
      <div className="jb-foot" aria-hidden="true" />
    </div>
  );
}
