'use client';
import { use, useEffect, useMemo, useState } from 'react';
import { browser } from 'react-dom';
import { useRouter } from 'next/navigation';
import { combineJournals, formatRange, isDemoJournal, type Journal } from '@tj/core';
import { deleteJournal, listJournals, photoUrl, saveJournal } from '@/lib/db';
import { useTemplates } from '@/lib/hooks';
import { useSettings } from '@/lib/settings';
import { CoverThumb } from '@/components/CoverThumb';

/** Pick several journeys and make one book from them (each journey becomes a chapter). */
export default function Combine() {
  use(browser('Journals are stored in this browser.'));
  const router = useRouter();
  const templates = useTemplates();
  const { name } = useSettings();
  const [journals, setJournals] = useState<Journal[] | null>(null);
  const [covers, setCovers] = useState<Record<string, Record<string, string>>>({});
  const [picked, setPicked] = useState<string[]>(() => new URLSearchParams(location.search).get('ids')?.split(',').filter(Boolean) ?? []);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [chapters, setChapters] = useState(true);
  const [merge, setMerge] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listJournals().then(async (js) => {
      const list = js.filter((j) => !j.plan);
      setJournals(list);
      const pairs = await Promise.all(list.map(async (j) => {
        const p = j.coverPhoto ?? j.entries.find((e) => e.photos.length)?.photos[0];
        return [j.id, p ? { [p.id]: await photoUrl(p.ref) } : {}] as const;
      }));
      setCovers(Object.fromEntries(pairs));
    });
  }, []);

  const chosen = useMemo(() => (journals ?? []).filter((j) => picked.includes(j.id)), [journals, picked]);
  const years = [...new Set(chosen.map((j) => (j.startDate ?? j.createdAt).slice(0, 4)))];
  const suggested = chosen.length ? `${[...new Set(chosen.map((j) => j.destination).filter(Boolean))].slice(0, 2).join(' & ') || 'My journeys'} ${years.length === 1 ? years[0] : ''}`.trim() : '';
  const memories = chosen.reduce((n, j) => n + j.entries.length, 0);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function make() {
    if (chosen.length < 2) return;
    if (merge && !confirm(`Make one book and remove the ${chosen.length} separate journals? Their memories and photos move into the new book.`)) return;
    setBusy(true);
    const j = combineJournals(chosen, {
      title: title.trim() || suggested || 'My journeys',
      subtitle: subtitle.trim() || undefined,
      author: name || undefined,
      templateId: templateId || chosen[0].templateId,
      chapterPages: chapters,
    });
    await saveJournal(j);
    // the new book uses the same photos, so removing the old journals keeps them (they're still in use)
    if (merge) for (const old of chosen) await deleteJournal(old);
    router.push(`/book?id=${j.id}`);
  }

  if (!journals) return <div className="wrap muted">Loading your journeys…</div>;
  return (
    <div className="wrap fade-in combine">
      <div className="eyebrow">One book from several trips</div>
      <h1 className="display">Combine journeys</h1>
      <p className="lead">Pick the journeys to put together, like every trip of a year. Each one becomes a chapter, oldest first.</p>

      <div className="combine-grid">
        {journals.map((j) => {
          const on = picked.includes(j.id);
          return (
            <button key={j.id} type="button" className={`combine-pick ${on ? 'on' : ''}`} onClick={() => toggle(j.id)} aria-pressed={on}>
              <span className="combine-check" aria-hidden="true">{on ? picked.indexOf(j.id) + 1 : ''}</span>
              <CoverThumb journal={j} template={templates.find(j.templateId)} photoSrc={covers[j.id] ?? {}} />
              <b>{j.title || 'Untitled journal'}{isDemoJournal(j) && <span className="demo-badge">Demo</span>}</b>
              <small>{[j.destination, formatRange(j.startDate, j.endDate)].filter(Boolean).join(' · ') || `${j.entries.length} memories`}</small>
            </button>
          );
        })}
      </div>

      <section className="combine-form">
        <div className="grid2">
          <div><span className="label">Book title</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={suggested || 'Ethiopia 2026'} /></div>
          <div><span className="label">Subtitle (optional)</span><input className="input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="A year of weekends away" /></div>
        </div>
        <span className="label">Book design</span>
        <select className="input" value={templateId || chosen[0]?.templateId || ''} onChange={(e) => setTemplateId(e.target.value)}>
          {templates.all.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <label className="plan-toggle" style={{ marginTop: 14 }}>
          <input type="checkbox" checked={chapters} onChange={(e) => setChapters(e.target.checked)} />
          <span><b>A title page for each journey</b><small>Its cover photo, name, place and dates before its memories.</small></span>
        </label>
        <label className="plan-toggle" style={{ marginTop: 10 }}>
          <input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} />
          <span><b>Merge: remove the separate journals</b><small>Off: the originals stay as they are and the new book is a copy.</small></span>
        </label>
        <div className="row" style={{ marginTop: 18, alignItems: 'center' }}>
          <span className="small muted">{chosen.length < 2 ? 'Pick at least two journeys.' : `${chosen.length} journeys · ${memories} memories`}</span>
          <span className="spacer" />
          <button className="btn ghost" onClick={() => router.push('/')}>Cancel</button>
          <button className="btn primary" disabled={chosen.length < 2 || busy} onClick={make}>{busy ? 'Making the book…' : merge ? 'Merge into one book' : 'Make the book'}</button>
        </div>
      </section>
    </div>
  );
}
