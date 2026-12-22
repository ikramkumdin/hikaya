'use client';
import { demoPhotoSrc } from '@/lib/demo';
import { use, useMemo, useState } from 'react';
import { browser } from 'react-dom';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  SAMPLE_JOURNAL, customizeTemplate, findTemplate, paginate, renderPaginatedBook, uid, type BookTemplate,
} from '@tj/core';
import { deleteTemplate, saveTemplate, saveJournal } from '@/lib/db';
import { useJournal, usePhotoSrc, useTemplates } from '@/lib/hooks';
import { BookFrame } from '@/components/BookFrame';
import { Spread } from '@/components/Spread';
import { TemplateControls } from '@/components/TemplateControls';

export default function Templates() {
  use(browser('Custom templates are stored in this browser.'));
  const params = useSearchParams();
  const edit = params.get('edit');
  const templates = useTemplates();
  if (edit) return <TemplateDesigner key={edit} baseId={edit} journalId={params.get('journal')} templates={templates} />;

  return (
    <div className="wrap">
      <div className="eyebrow">Book designs</div>
      <h1 className="display">Templates</h1>
      <p className="lead" style={{ marginBottom: 34 }}>Each design has its own personality: the editorial magazine, the calm photobook, the expedition notebook, the vintage scrapbook. Customize any of them.</p>
      {templates.custom.length > 0 && (
        <>
          <h2 className="h2" style={{ marginBottom: 18 }}>My designs</h2>
          <div className="tpl-grid" style={{ marginBottom: 36 }}>
            {templates.custom.map((t) => <TemplateCard key={t.id} t={t} />)}
          </div>
          <h2 className="h2" style={{ marginBottom: 18 }}>Built-in</h2>
        </>
      )}
      <div className="tpl-grid">
        {templates.all.filter((t) => t.builtIn).map((t) => <TemplateCard key={t.id} t={t} />)}
      </div>
    </div>
  );
}

function TemplateCard({ t }: { t: BookTemplate }) {
  return (
    <div className="card tpl-card">
      <div className="tpl-thumb">
        <Spread journal={SAMPLE_JOURNAL} template={t} photoSrc={SAMPLE_SRC} height={250} width={330} />
      </div>
      <div className="tpl-body">
        <div className="row">
          <h3 className="h3">{t.name}</h3>
          <span className="spacer" />
          <span className="badge">{t.pageSize}</span>
        </div>
        <p className="small muted" style={{ margin: 0, flex: 1 }}>{t.description}</p>
        <div className="row" style={{ marginTop: 8 }}>
          <Link className="btn small primary" href={`/templates?edit=${t.id}`}>{t.builtIn ? 'Customize' : 'Edit'}</Link>
        </div>
      </div>
    </div>
  );
}

const SAMPLE_SRC = demoPhotoSrc();

// ------------------------------------------------------------------------------------------

function TemplateDesigner({ baseId, journalId, templates }: { baseId: string; journalId: string | null; templates: ReturnType<typeof useTemplates> }) {
  const router = useRouter();
  const { journal } = useJournal(journalId);
  const photoSrc = usePhotoSrc(journal);
  const base = findTemplate(baseId, templates.custom);
  const [newId] = useState(() => uid('t_'));
  const [draft, setDraft] = useState<BookTemplate | null>(null);
  const t = useMemo(() => draft ?? (base.builtIn ? customizeTemplate(base, newId) : base), [draft, base, newId]);
  const dirty = draft !== null;

  const set = <K extends keyof BookTemplate>(k: K, v: BookTemplate[K]) => setDraft({ ...t, [k]: v });

  const previewJournal = journal && journal.entries.length ? journal : SAMPLE_JOURNAL;
  const src = journal && journal.entries.length ? photoSrc : demoPhotoSrc();
  const html = useMemo(() => renderPaginatedBook(previewJournal, t, paginate(previewJournal, t), { photoSrc: src, mode: 'screen' }), [previewJournal, t, src]);

  async function save(useIt: boolean) {
    await saveTemplate({ ...t, builtIn: false });
    templates.reload();
    setDraft(null);
    if (useIt && journal) {
      await saveJournal({ ...journal, templateId: t.id, updatedAt: new Date().toISOString() });
      router.push(`/book?id=${journal.id}`);
    } else {
      router.replace(`/templates?edit=${t.id}${journalId ? `&journal=${journalId}` : ''}`);
    }
  }

  async function remove() {
    if (!confirm(`Delete the template "${t.name}"? Journals using it will switch to the Editorial design.`)) return;
    await deleteTemplate(t.id);
    templates.reload();
    router.push('/templates');
  }

  const isSaved = templates.custom.some((c) => c.id === t.id);

  return (
    <div className="tpl-editor">
      <aside className="side">
        <Link href={journalId ? `/book?id=${journalId}` : '/templates'} className="btn small ghost">← Back</Link>
        <span className="label">Template name</span>
        <input className="input" value={t.name} onChange={(e) => set('name', e.target.value)} />
        {t.basedOn && <p className="small muted">Based on {findTemplate(t.basedOn).name}</p>}

        <TemplateControls t={t} onChange={(next) => setDraft(next)} />

        <div className="row" style={{ marginTop: 22 }}>
          {journal ? (
            <button className="btn primary" onClick={() => save(true)}>Save &amp; use for “{journal.title}”</button>
          ) : (
            <button className="btn primary" onClick={() => save(false)} disabled={!dirty && isSaved}>{isSaved ? 'Save changes' : 'Save template'}</button>
          )}
          {isSaved && <button className="btn small danger" onClick={remove}>Delete</button>}
        </div>
        {dirty && <p className="small muted">Unsaved changes</p>}
      </aside>
      <BookFrame html={html} title="Template preview" />
    </div>
  );
}
