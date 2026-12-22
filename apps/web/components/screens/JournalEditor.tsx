'use client';
import { use, useEffect, useMemo, useRef, useState } from 'react';
import { browser } from 'react-dom';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  LAYOUTS, metrics, normalizeTemplate, starterPage, withLayoutPreview, createEntry, findTemplate, formatDate, moveItem, paginate, renderFlipbookHtml, renderPaginatedBook,
  type BookTemplate, type EntryLayout, type Journal, type JournalEntry, type PhotoRef,
} from '@tj/core';
import { addPhoto, saveTemplate } from '@/lib/db';
import { useDebounced, useJournal, usePhotoSrc, useTemplates } from '@/lib/hooks';
import { BookFrame } from '@/components/BookFrame';
import { LayoutIcon } from '@/components/LayoutIcon';
import { PageDesigner } from '@/components/PageDesigner';
import { TemplateControls, TemplatePicker } from '@/components/TemplateControls';
import { TitleField } from '@/components/TitleField';

type Selection = 'book' | string;

export default function JournalEditor() {
  use(browser('The journal is stored in this browser.'));
  const params = useSearchParams();
  const id = params.get('id');
  const { journal, update, saving } = useJournal(id);
  const templates = useTemplates();
  const photoSrc = usePhotoSrc(journal);
  const [sel, setSel] = useState<Selection>(() => params.get('entry') ?? 'book');
  const [tab, setTab] = useState<'write' | 'design'>('write');
  /** On phones one pane shows at a time: the memories list, the book, or write/design. */
  const [pt, setPt] = useState<'memories' | 'book' | 'side'>(() => (params.get('entry') ? 'side' : 'book'));
  const [view, setView] = useState<'pages' | 'book'>('pages');
  const [draftT, setDraftT] = useState<BookTemplate | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const paneRef = useRef<HTMLDivElement>(null);

  const template = journal ? (draftT && draftT.id === journal.templateId ? draftT : templates.find(journal.templateId)) : null;
  const slowRaw = useDebounced(journal, 450);
  // the memory being edited shows its chosen layout, with placeholders where photos or the story are still missing
  const slow = useMemo(() => (slowRaw ? withLayoutPreview(slowRaw, sel === 'book' ? null : sel) : slowRaw), [slowRaw, sel]);
  const slowT = useDebounced(template, 250);
  const book = useMemo(() => (slow && slowT ? paginate(slow, slowT) : null), [slow, slowT]);
  const startPage = book && sel !== 'book' ? book.entryStartPage[sel] ?? 1 : 1;
  const html = useMemo(() => {
    if (!slow || !slowT || !book) return '';
    return view === 'book'
      ? renderFlipbookHtml(slow, slowT, { photoSrc, startPage })
      : renderPaginatedBook(slow, slowT, book, { photoSrc, mode: 'screen' });
    // startPage only matters when the book view opens or the selection changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slow, slowT, book, photoSrc, view, view === 'book' ? sel : null]);

  // scroll the page view to the selected entry
  useEffect(() => {
    if (!book || view !== 'pages') return;
    const page = sel === 'book' ? 1 : book.entryStartPage[sel];
    const t = setTimeout(() => {
      // scroll only the preview's own window (scrollIntoView would also scroll this page)
      const win = paneRef.current?.querySelector('iframe')?.contentWindow;
      const el = win?.document.querySelectorAll('.page')[page - 1];
      if (win && el) win.scrollTo({ top: el.getBoundingClientRect().top + win.scrollY - 16, behavior: 'smooth' });
    }, 300);
    return () => clearTimeout(t);
  }, [sel, book, view]);

  if (journal === undefined) return <div className="wrap muted">Opening your journal…</div>;
  if (journal === null)
    return (
      <div className="wrap">
        <p>This journal was not found on this device.</p>
        <Link className="btn" href="/">Back to the library</Link>
      </div>
    );

  const ownId = `t_${journal.id}`;
  const entry = journal.entries.find((e) => e.id === sel);
  const setEntry = (fn: (e: JournalEntry) => JournalEntry) => update((j) => ({ ...j, entries: j.entries.map((e) => (e.id === sel ? fn(e) : e)) }));

  /** Design edits become this journal's own style (built-in templates stay untouched). */
  function editDesign(next: BookTemplate) {
    const base = template!;
    const own: BookTemplate =
      next.id === ownId
        ? next
        : { ...next, id: ownId, name: `${journal!.title || 'My journal'} style`, builtIn: false, basedOn: base.builtIn ? base.id : base.basedOn ?? base.id };
    setDraftT(own);
    if (journal!.templateId !== ownId) update((j) => ({ ...j, templateId: ownId }));
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveTemplate(own).then(templates.reload), 500);
  }

  function addEntry() {
    const e = createEntry(template ?? undefined, { title: '', location: journal!.destination });
    update((j) => ({ ...j, entries: [...j.entries, e] }));
    setSel(e.id);
    setTab('write');
    setPt('side');
  }

  function removeEntry(e: JournalEntry) {
    if (!confirm(`Delete the entry "${e.title || 'Untitled'}"?`)) return;
    update((j) => ({ ...j, entries: j.entries.filter((x) => x.id !== e.id) }));
    setSel('book');
  }

  const coverRef = journal.coverPhoto ?? journal.entries.find((e) => e.photos.length)?.photos[0];

  return (
    <div className={`editor pt-${pt}`}>
      {/* ---------------- left: entries & pages */}
      <aside className="pane nav-pane">
        <div className="row">
          <Link href="/" className="btn small ghost">← Library</Link>
          <span className="spacer" />
          <span className="saving">{saving ? 'Saving…' : 'Saved'}</span>
        </div>
        <div className="nav-title">{journal.title || 'Untitled journal'}</div>
        <div className="tiny" style={{ margin: '0 8px 14px' }}>{book ? `${book.pages.length} pages` : ''}{template ? ` · ${template.name}` : ''}</div>

        <ul className="nav-list">
          <li className={`nav-item ${sel === 'book' ? 'active' : ''}`} onClick={() => { setSel('book'); setTab('write'); setPt('side'); }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {coverRef && photoSrc[coverRef.id] ? <img className="nav-thumb" src={photoSrc[coverRef.id]} alt="" /> : <span className="nav-thumb">✦</span>}
            <span className="t"><b>Cover &amp; details</b><span>p. 1–2</span></span>
          </li>
        </ul>
        <span className="label" style={{ marginLeft: 8 }}>Memories</span>
        <ul className="nav-list">
          {journal.entries.map((e, i) => {
            const p = book?.entryStartPage[e.id];
            return (
              <li key={e.id} className={`nav-item ${sel === e.id ? 'active' : ''}`} onClick={() => { setSel(e.id); setTab('write'); setPt('side'); }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {e.photos[0] && photoSrc[e.photos[0].id] ? <img className="nav-thumb" src={photoSrc[e.photos[0].id]} alt="" /> : <span className="nav-thumb">{String(i + 1).padStart(2, '0')}</span>}
                <span className="t">
                  <b>{e.title || 'Untitled'}</b>
                  <span>{[p ? `p. ${p}` : '', formatDate(e.date, true)].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="tools" onClick={(ev) => ev.stopPropagation()}>
                  <button className="icon-btn" title="Move up" onClick={() => update((j) => ({ ...j, entries: moveItem(j.entries, i, i - 1) }))}>↑</button>
                  <button className="icon-btn" title="Move down" onClick={() => update((j) => ({ ...j, entries: moveItem(j.entries, i, i + 1) }))}>↓</button>
                  <button className="icon-btn" title="Delete" onClick={() => removeEntry(e)}>✕</button>
                </span>
              </li>
            );
          })}
        </ul>
        <button className="btn small" style={{ width: '100%', marginTop: 6 }} onClick={addEntry}>＋ Add a memory</button>
      </aside>

      {/* ---------------- center: the live book */}
      <section className="book-pane" ref={paneRef}>
        <div className="book-bar">
          <div className="seg">
            <button className={view === 'pages' ? 'on' : ''} onClick={() => setView('pages')}>{entry?.layout === 'custom' ? 'Design page' : 'Pages'}</button>
            <button className={view === 'book' ? 'on' : ''} onClick={() => setView('book')}>Book preview</button>
          </div>
          <span className="spacer" />
          <Link className="btn small primary" href={`/book?id=${journal.id}`}>Export PDF</Link>
        </div>
        {entry?.layout === 'custom' && view === 'pages' && template ? (
          <PageDesigner key={entry.id} entry={entry} setEntry={setEntry} template={template} photoSrc={photoSrc} />
        ) : (
          html && <BookFrame html={html} title="Live book preview" />
        )}
      </section>

      {/* ---------------- right: write / design */}
      <aside className="side-pane">
        <div className="side-tabs">
          <button className={tab === 'write' ? 'on' : ''} onClick={() => setTab('write')}>Write</button>
          <button className={tab === 'design' ? 'on' : ''} onClick={() => setTab('design')}>Design</button>
        </div>
        <div className="side-body">
          {tab === 'design' && template ? (
            <>
              <span className="label" style={{ marginTop: 0 }}>Book design</span>
              <TemplatePicker
                templates={templates.all.filter((t) => t.builtIn || t.id === ownId)}
                value={journal.templateId}
                onPick={(tid) => {
                  setDraftT(null);
                  update((j) => ({ ...j, templateId: tid }));
                }}
              />
              {template.id === ownId && template.basedOn && (
                <p className="small muted">Your own style, based on {findTemplate(template.basedOn).name}.</p>
              )}
              <TemplateControls t={template} onChange={editDesign} />
            </>
          ) : sel === 'book' || !entry ? (
            <BookDetails journal={journal} update={update} photoSrc={photoSrc} />
          ) : (
            <EntryEditor
              key={entry.id} entry={entry} setEntry={setEntry} photoSrc={photoSrc} onCover={(p) => update((j) => ({ ...j, coverPhoto: p }))}
              onCustom={() => {
                // switching to Custom starts from a page with this memory's title, first photo and story, then opens the page editor
                if (template && !entry.pages?.length) setEntry((e) => ({ ...e, pages: [starterPage(e, metrics(normalizeTemplate(template)))] }));
                setView('pages');
                setPt('book');
              }}
            />
          )}
        </div>
      </aside>

      {/* ---------------- phones: bottom toolbar */}
      <nav className="ed-bar" aria-label="Journal">
        <Link href="/"><Ico d="M15 5l-7 7 7 7" />Library</Link>
        <button className={pt === 'memories' ? 'on' : ''} onClick={() => setPt('memories')}><Ico d="M5 6h14M5 12h14M5 18h9" />Memories</button>
        <button className={pt === 'book' ? 'on' : ''} onClick={() => setPt('book')}><Ico d="M4 5h6v14H4zM14 5h6v14h-6z" />Book</button>
        <button className={pt === 'side' && tab === 'write' ? 'on' : ''} onClick={() => { setTab('write'); setPt('side'); }}><Ico d="M4 20h4L19 9l-4-4L4 16z" />Write</button>
        <button className={pt === 'side' && tab === 'design' ? 'on' : ''} onClick={() => { setTab('design'); setPt('side'); }}><Ico d="M12 3a9 9 0 100 18c1 0 1.5-.8 1.5-1.5 0-1.2-1-1.5-1-2.5s.8-1.5 2-1.5H17a4 4 0 004-4c0-4.4-4-8.5-9-8.5zM7.5 12h.01M10 7.5h.01M15 8h.01" />Design</button>
        <Link href={`/book?id=${journal.id}`}><Ico d="M12 4v11M7 10l5 5 5-5M5 20h14" />Export</Link>
      </nav>
    </div>
  );
}

function Ico({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}

// ------------------------------------------------------------------------------------------

function BookDetails({ journal, update, photoSrc }: { journal: Journal; update: (fn: (j: Journal) => Journal) => void; photoSrc: Record<string, string> }) {
  const set = <K extends keyof Journal>(k: K, v: Journal[K]) => update((j) => ({ ...j, [k]: v }));
  const coverInput = useRef<HTMLInputElement>(null);
  return (
    <div className="fade-in">
      <div className="eyebrow">Cover &amp; details</div>
      <TitleField label="Journal title" value={journal.title} placeholder="Journal title" onChange={(v) => set('title', v)} />
      <input className="input" value={journal.subtitle ?? ''} placeholder="Subtitle" aria-label="Subtitle" onChange={(e) => set('subtitle', e.target.value)} />
      <span className="label">Destination</span>
      <input className="input" value={journal.destination ?? ''} placeholder="Ethiopian Highlands" aria-label="Destination" onChange={(e) => set('destination', e.target.value)} />
      <div className="grid2">
        <div><span className="label">From</span><input className="input" type="date" value={journal.startDate ?? ''} aria-label="Trip starts" onChange={(e) => set('startDate', e.target.value)} /></div>
        <div><span className="label">To</span><input className="input" type="date" value={journal.endDate ?? ''} aria-label="Trip ends" onChange={(e) => set('endDate', e.target.value)} /></div>
      </div>
      <span className="label">Author</span>
      <input className="input" value={journal.author ?? ''} placeholder="Your name" aria-label="Author" onChange={(e) => set('author', e.target.value)} />
      <span className="label">Dedication</span>
      <input className="input" value={journal.dedication ?? ''} placeholder="For everyone who said yes to the early alarm." aria-label="Dedication" onChange={(e) => set('dedication', e.target.value)} />

      <span className="label">Cover photo</span>
      {journal.coverPhoto && photoSrc[journal.coverPhoto.id] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="cover-pick" src={photoSrc[journal.coverPhoto.id]} alt="Cover" />
      ) : (
        <div className="add-photo" onClick={() => coverInput.current?.click()}>＋ Choose a cover photo<span className="small">or use ★ on any entry photo</span></div>
      )}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn small" onClick={() => coverInput.current?.click()}>Upload</button>
        {journal.coverPhoto && <button className="btn small ghost danger" onClick={() => set('coverPhoto', undefined)}>Remove</button>}
      </div>
      <input ref={coverInput} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) set('coverPhoto', await addPhoto(f)); e.target.value = ''; }} />
    </div>
  );
}

// ------------------------------------------------------------------------------------------

function EntryEditor({ entry, setEntry, photoSrc, onCover, onCustom }: { entry: JournalEntry; setEntry: (fn: (e: JournalEntry) => JournalEntry) => void; photoSrc: Record<string, string>; onCover: (p: PhotoRef) => void; onCustom: () => void }) {
  const set = <K extends keyof JournalEntry>(k: K, v: JournalEntry[K]) => setEntry((e) => ({ ...e, [k]: v }));
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [localSrc, setLocalSrc] = useState<Record<string, string>>({});
  const [more, setMore] = useState(!!(entry.elevation || entry.coordinates));

  async function addFiles(files: FileList | File[] | null) {
    if (!files) return;
    setBusy(true);
    try {
      const added: PhotoRef[] = [];
      for (const f of Array.from(files)) {
        if (!f.type.startsWith('image/')) continue;
        const p = await addPhoto(f);
        added.push(p);
        setLocalSrc((s) => ({ ...s, [p.id]: URL.createObjectURL(f) }));
      }
      setEntry((e) => ({ ...e, photos: [...e.photos, ...added] }));
    } catch (err) {
      alert(`Could not add that photo: ${(err as Error).message}. HEIC photos may need to be exported as JPG first.`);
    } finally {
      setBusy(false);
    }
  }

  const src = (p: PhotoRef) => photoSrc[p.id] || localSrc[p.id];
  const words = entry.text.trim() ? entry.text.trim().split(/\s+/).length : 0;

  return (
    <div className="fade-in">
      <div className="eyebrow">Memory</div>
      <TitleField label="Memory title" value={entry.title} placeholder="Sunrise on Entoto" onChange={(v) => set('title', v)} autoFocus={!entry.title} />
      <div className="grid2">
        <div><span className="label">Date</span><input className="input" type="date" value={entry.date ?? ''} aria-label="Date" onChange={(e) => set('date', e.target.value)} /></div>
        <div><span className="label">Place</span><input className="input" value={entry.location ?? ''} placeholder="Entoto, Addis Ababa" aria-label="Place" onChange={(e) => set('location', e.target.value)} /></div>
      </div>
      {more ? (
        <div className="grid2">
          <div><span className="label">Elevation</span><input className="input" value={entry.elevation ?? ''} placeholder="3,200 m" aria-label="Elevation" onChange={(e) => set('elevation', e.target.value)} /></div>
          <div><span className="label">Coordinates</span><input className="input" value={entry.coordinates ?? ''} placeholder="9.10° N, 38.76° E" aria-label="Coordinates" onChange={(e) => set('coordinates', e.target.value)} /></div>
        </div>
      ) : (
        <button className="btn ghost small" style={{ marginTop: 6, paddingLeft: 0 }} onClick={() => setMore(true)}>＋ Elevation &amp; coordinates</button>
      )}

      <span className="label">Story · {words} words</span>
      <textarea className="textarea" rows={11} value={entry.text} aria-label="Story" placeholder={'What happened? What did you see, hear, taste? How did it feel?\n\nLeave an empty line between paragraphs.'} onChange={(e) => set('text', e.target.value)} />

      <span className="label">A line to remember</span>
      <input className="input" value={entry.highlight ?? ''} placeholder="For a few minutes nobody said anything." aria-label="A line to remember" onChange={(e) => set('highlight', e.target.value)} />

      <span className="label">Photos · the first one opens the page</span>
      <div className="photos-edit" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
        {entry.photos.map((p, i) => (
          <div key={p.id} className="photo-tile">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {src(p) ? <img src={src(p)} alt={p.caption ?? ''} /> : <div style={{ aspectRatio: '4/3', background: 'var(--sand)' }} />}
            <input value={p.caption ?? ''} placeholder="Caption" aria-label="Photo caption" onChange={(e) => setEntry((en) => ({ ...en, photos: en.photos.map((x) => (x.id === p.id ? { ...x, caption: e.target.value } : x)) }))} />
            <div className="tools">
              <button className="icon-btn" title="Move left" onClick={() => setEntry((en) => ({ ...en, photos: moveItem(en.photos, i, i - 1) }))}>←</button>
              <button className="icon-btn" title="Use as book cover" onClick={() => onCover(p)}>★</button>
              <button className="icon-btn" title="Remove" onClick={() => setEntry((en) => ({ ...en, photos: en.photos.filter((x) => x.id !== p.id) }))}>✕</button>
              <button className="icon-btn" title="Move right" onClick={() => setEntry((en) => ({ ...en, photos: moveItem(en.photos, i, i + 1) }))}>→</button>
            </div>
          </div>
        ))}
        <div className="add-photo" onClick={() => fileRef.current?.click()}>{busy ? 'Adding…' : <>＋ Add photos<span className="small">or drop them here</span></>}</div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />

      <span className="label">Page layout</span>
      <div className="layouts">
        {(Object.keys(LAYOUTS) as EntryLayout[]).map((l) => (
          <button key={l} className={`layout-opt ${entry.layout === l ? 'active' : ''}`} onClick={() => { set('layout', l); if (l === 'custom') onCustom(); }} title={LAYOUTS[l].hint}>
            <LayoutIcon layout={l} />
            {LAYOUTS[l].label}
          </button>
        ))}
      </div>
      {entry.layout === 'custom' && (
        <p className="small muted" style={{ marginTop: 8 }}>
          You design this memory&apos;s pages yourself: add text and photos and drag them anywhere.{' '}
          <button className="btn ghost small" style={{ padding: 0 }} onClick={onCustom}>Open the page editor →</button>
        </p>
      )}
    </div>
  );
}
