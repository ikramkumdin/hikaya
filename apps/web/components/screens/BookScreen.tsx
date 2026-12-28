'use client';
import { use, useMemo, useState } from 'react';
import { browser } from 'react-dom';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { PAGE_SIZES, allPhotos, paginate, renderFlipbookHtml, renderPaginatedBook } from '@tj/core';
import { exportBundle, photoUrls } from '@/lib/db';
import { downloadBlob, safeFileName, useJournal, usePhotoSrc, useTemplates, useTripBook } from '@/lib/hooks';
import { BookFrame, printBook } from '@/components/BookFrame';
import { TemplatePicker } from '@/components/TemplateControls';
import { JournalDetailsDialog, MergeJournalDialog, TripDetailsDialog } from '@/components/Dialogs';

export default function BookScreen() {
  use(browser('The journal is stored in this browser.'));
  const params = useSearchParams();
  // ?id= one trip · ?book= a journal (several trips in one book)
  const bookId = params.get('book');
  const single = useJournal(bookId ? null : params.get('id'));
  const multi = useTripBook(bookId);
  const journal = bookId ? multi.journal : single.journal;
  const update = (f: (j: NonNullable<typeof journal>) => NonNullable<typeof journal>) => {
    if (!journal) return;
    if (bookId) multi.save({ templateId: f(journal).templateId });
    else single.update(f);
  };
  const templates = useTemplates();
  const photoSrc = usePhotoSrc(journal);
  const [printing, setPrinting] = useState(false);
  const [view, setView] = useState<'book' | 'pages'>('book');
  const [dlg, setDlg] = useState<'details' | 'merge' | null>(null);

  const template = journal ? templates.find(journal.templateId) : null;
  const book = useMemo(() => (journal && template ? paginate(journal, template) : null), [journal, template]);
  const html = useMemo(() => {
    if (!journal || !template || !book) return '';
    return view === 'book' ? renderFlipbookHtml(journal, template, { photoSrc }) : renderPaginatedBook(journal, template, book, { photoSrc, mode: 'screen' });
  }, [journal, template, book, photoSrc, view]);

  if (journal === undefined) return <div className="wrap muted">Opening…</div>;
  if (!journal || !template || !book) return <div className="wrap">{bookId ? 'Journal' : 'Trip'} not found. <Link href={bookId ? '/journals' : '/'}>Back</Link></div>;

  const empty = journal.entries.filter((e) => !e.text.trim() && !e.photos.length).length;
  const ownId = `t_${journal.id}`;

  async function exportPdf() {
    setPrinting(true);
    // the PDF gets the full-size photos; the preview only ever loads screen copies
    const full = await photoUrls(allPhotos(journal!), true);
    await printBook(renderPaginatedBook(journal!, template!, book!, { photoSrc: full, mode: 'print' }));
    setPrinting(false);
  }

  return (
    <div className="book-screen">
      <aside className="side">
        {bookId
          ? <Link href="/journals" className="btn small ghost">← Your journals</Link>
          : <Link href={`/journal?id=${journal.id}`} className="btn small ghost">← Back to writing</Link>}
        <div className="eyebrow" style={{ marginTop: 18 }}>{bookId ? `Journal · ${multi.trips.length} trips` : journal.destination || 'Your book'}</div>
        <h2 className="h2" style={{ margin: '6px 0 4px' }}>{journal.title}</h2>
        <p className="tiny" style={{ marginTop: 0 }}>{book.pages.length} pages · {PAGE_SIZES[template.pageSize].label}</p>

        <button className="btn primary lg" style={{ width: '100%', marginTop: 10 }} onClick={exportPdf} disabled={printing}>
          {printing ? 'Preparing…' : 'Export PDF'}
        </button>
        <p className="small muted" style={{ lineHeight: 1.55 }}>
          The print window opens. Choose <b>Save as PDF</b>: paper size and margins come from the template. If colours are missing, turn on <b>Background graphics</b>.
        </p>
        {bookId && (
          <>
            <span className="label">Trips in this journal</span>
            <ol className="book-trips">
              {multi.trips.map((t) => <li key={t.id}><Link href={`/journal?id=${t.id}`}>{t.title || 'Untitled trip'}</Link></li>)}
            </ol>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn small" onClick={() => setDlg('details')}>Edit details</button>
              <Link className="btn small" href={`/journals/edit?id=${bookId}`}>Add or remove trips</Link>
              <button className="btn small ghost" onClick={() => setDlg('merge')}>Make it one trip</button>
            </div>
          </>
        )}
        {!bookId && <button className="btn small" style={{ marginTop: 8 }} onClick={() => setDlg('details')}>Edit trip details</button>}
        {empty > 0 && <p className="small" style={{ color: 'var(--terracotta)' }}>{empty} memor{empty === 1 ? 'y is' : 'ies are'} still empty.</p>}

        <span className="label">Design</span>
        <TemplatePicker templates={templates.all.filter((t) => t.builtIn || t.id === ownId)} value={journal.templateId} onPick={(tid) => update((j) => ({ ...j, templateId: tid }))} />
        <p className="small muted">Fine-tune fonts, colours and layouts in the editor&apos;s <i>Design</i> tab.</p>

        {!bookId && (
          <>
            <span className="label">Move to another device</span>
            <button className="btn small" onClick={async () => downloadBlob(await exportBundle(journal, templates.custom), `${safeFileName(journal.title)}.journal.json`)}>
              Download .journal file
            </button>
            <p className="small muted">Open it in the phone app (or another browser) with <i>Import</i>. Photos and your design come along.</p>
          </>
        )}
      </aside>
      <div className="viewer">
        <div className="book-bar">
          <div className="seg">
            <button className={view === 'book' ? 'on' : ''} onClick={() => setView('book')}>Book preview</button>
            <button className={view === 'pages' ? 'on' : ''} onClick={() => setView('pages')}>All pages</button>
          </div>
        </div>
        <BookFrame html={html} />
      </div>
      {dlg === 'details' && bookId && multi.book && <JournalDetailsDialog book={multi.book} trips={multi.trips} close={() => setDlg(null)} done={() => window.dispatchEvent(new Event('hikaya:changed'))} />}
      {dlg === 'merge' && bookId && multi.book && <MergeJournalDialog book={multi.book} trips={multi.trips} close={() => setDlg(null)} />}
      {dlg === 'details' && !bookId && single.journal && <TripDetailsDialog trip={single.journal} close={() => setDlg(null)} done={() => location.reload()} />}
    </div>
  );
}
