'use client';
import { use, useEffect, useRef, useState } from 'react';
import { browser } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BUILT_IN_TEMPLATES, SAMPLE_JOURNAL, formatRange, isDemoJournal, uid, type Journal, type PhotoRef } from '@tj/core';
import { deleteJournal, exportBackup, importFile, listJournals, photoUrl, saveJournal, type ImportChoice, type ImportClash } from '@/lib/db';
import { ImportDialog } from '@/components/ImportDialog';
import { backupFileName, lastBackup, markBackedUp, needsBackup, saveFile } from '@/lib/backup';
import { useTemplates } from '@/lib/hooks';
import { useSettings } from '@/lib/settings';
import { demoPhotoSrc } from '@/lib/demo';
import { CoverThumb } from '@/components/CoverThumb';
import { Spread } from '@/components/Spread';
import { TripPlans } from '@/components/TripPlans';
import { signIn, useCloud } from '@/lib/cloud';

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
  const [backing, setBacking] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  useEffect(() => setLastSaved(lastBackup()), []);

  async function backup() {
    setBacking(true);
    try {
      const { blob } = await exportBackup(templates.custom);
      await saveFile(blob, backupFileName());
      markBackedUp();
      setLastSaved(lastBackup());
    } catch (e) {
      if ((e as Error).name !== 'AbortError') alert(`The backup could not be saved: ${(e as Error).message}`);
    } finally {
      setBacking(false);
    }
  }

  const [ask, setAsk] = useState<{ clashes: ImportClash[]; resolve: (c: ImportChoice) => void } | null>(null);
  const reload = () => listJournals().then(setJournals);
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

  async function remove(j: Journal) {
    if (!confirm(`Delete "${j.title}"? This removes it and its photos from this device and can't be undone.`)) return;
    await deleteJournal(j);
    reload();
  }

  const recent = journals?.[0];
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
              <Link className="btn primary lg" href="/new">Create your first journal</Link>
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

  return (
    <div className="wrap fade-in">
      <header className="lib-head">
        <div style={{ flex: 1, minWidth: 280 }}>
          <div className="eyebrow">{greeting()}{name ? `, ${name}` : ''}</div>
          <h1 className="display">Your journeys</h1>
          <p className="lead">Every journey has a story. Capture the little moments.</p>
        </div>
        <div className="row">
          <Link className="btn primary lg" href="/new">＋ Create journal</Link>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>Import</button>
          {importInput}
        </div>
      </header>

      {journals && journals.length > 0 && (
        <section className={`backup-card ${needsBackup(journals) && !cloud.user ? 'due' : ''}`}>
          <div>
            <b>{cloud.user ? 'Saved in your account' : needsBackup(journals) ? 'Time for a backup' : 'Your journals live on this device'}</b>
            <p className="small muted">
              {cloud.user
                ? `Signed in as ${cloud.user.email}: your journals and photos sync to your account. A backup file is still a good extra copy.`
                : cloud.available
                  ? 'Sign in with Google (the same account as MIZAN and Lifolio) to keep every journal and photo in your account and open them on any device.'
                  : <>{lastSaved ? `Backup file created ${ago(lastSaved)}. ` : 'No backup yet. '}One file holds every journal and photo. Save it to Google Drive (on iPhone: Share → Drive), and use Import to restore it.</>}
            </p>
          </div>
          {cloud.available && !cloud.user && <button className="btn primary" onClick={() => signIn()}>Sign in with Google</button>}
          <button className="btn accent" onClick={backup} disabled={backing}>{backing ? 'Preparing…' : 'Back up all'}</button>
        </section>
      )}

      {journals === null ? (
        <p className="muted">Loading your library…</p>
      ) : (
        <>
          {recent && (
            <Link href={`/journal?id=${recent.id}`} className="feature">
              <CoverThumb journal={recent} template={templates.find(recent.templateId)} photoSrc={covers[recent.id] ?? {}} />
              <div>
                <div className="eyebrow">Continue where you left off · {ago(recent.updatedAt)}{isDemoJournal(recent) && <span className="demo-badge">Demo</span>}</div>
                <h2 className="h2" style={{ margin: '10px 0 8px' }}>{recent.title || 'Untitled journal'}</h2>
                <div className="tiny">{[recent.destination, formatRange(recent.startDate, recent.endDate)].filter(Boolean).join('  ·  ')}</div>
                <p className="muted" style={{ margin: '16px 0 22px', lineHeight: 1.6 }}>
                  {recent.entries.length
                    ? <>{recent.entries.length} {recent.entries.length === 1 ? 'memory' : 'memories'} so far. Last: <i>{recent.entries.at(-1)!.title || 'Untitled'}</i>.</>
                    : 'No memories yet. Start with the first day.'}
                </p>
                <div className="row">
                  <span className="btn primary">Keep writing</span>
                  <span className="btn" onClick={(e) => { e.preventDefault(); router.push(`/book?id=${recent.id}`); }}>Open as a book</span>
                </div>
              </div>
            </Link>
          )}

          <TripPlans journals={journals} covers={covers} find={templates.find} onChange={reload} />

          <div className="row" style={{ marginBottom: 22, alignItems: 'baseline' }}>
            <h2 className="h2">All journeys</h2>
            <span className="tiny">{journals.length}</span>
          </div>
          <div className="masonry">
            <Link href="/new" className="new-card"><span>＋</span><span>New journey</span></Link>
            {journals.map((j) => (
              <div key={j.id}>
                <Link href={`/journal?id=${j.id}`} className="jcard">
                  <CoverThumb journal={j} template={templates.find(j.templateId)} photoSrc={covers[j.id] ?? {}} />
                </Link>
                <div className="jcard">
                  <div className="meta">
                    <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                      <Link href={`/journal?id=${j.id}`} className="h3" style={{ textDecoration: 'none', flex: 1 }}>{j.title || 'Untitled journal'}{isDemoJournal(j) && <span className="demo-badge">Demo</span>}{j.plan && <span className="demo-badge plan-badge">Planned</span>}</Link>
                      <button className="icon-btn" title="Delete journal" onClick={() => remove(j)}>✕</button>
                    </div>
                    <span className="tiny">{[j.destination, formatRange(j.startDate, j.endDate)].filter(Boolean).join(' · ') || `${j.entries.length} entries`}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>
            Want to see how it works? <button className="btn ghost small" onClick={demo}>Add the demo journal</button>
          </p>
        </>
      )}
    </div>
  );
}
