'use client';
import { use, useMemo, useRef, useState } from 'react';
import { browser } from 'react-dom';
import { useRouter } from 'next/navigation';
import { BUILT_IN_TEMPLATES, createEntry, createJournal, today, type Journal, type PhotoRef } from '@tj/core';
import { addPhoto, saveJournal } from '@/lib/db';
import { useTemplates } from '@/lib/hooks';
import { useSettings } from '@/lib/settings';
import { CoverThumb } from '@/components/CoverThumb';
import { CURRENCIES } from '@/components/TripPlans';
import { saveTripWish, useCloud } from '@/lib/cloud';
import { photoUrl } from '@/lib/db';

const STEPS = ['Name', 'When & where', 'Cover', 'Design', 'First memory'];

export default function NewJourney() {
  use(browser('The new journal is saved in this browser.'));
  const router = useRouter();
  const { name: myName } = useSettings();
  const templates = useTemplates();
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStart] = useState('');
  const [endDate, setEnd] = useState('');
  const [cover, setCover] = useState<PhotoRef | undefined>();
  const [coverUrl, setCoverUrl] = useState('');
  const [templateId, setTemplateId] = useState(BUILT_IN_TEMPLATES[0].id);
  const [firstTitle, setFirstTitle] = useState('');
  const [busy, setBusy] = useState(false);
  // a trip you're still planning: a budget, and (signed in) a place on the shared wishlist to save for it
  const [planning, setPlanning] = useState(() => new URLSearchParams(location.search).get('plan') === '1');
  const [budget, setBudget] = useState('');
  const [cur, setCur] = useState('ETB');
  const [toWishlist, setToWishlist] = useState(true);
  const { user } = useCloud();
  const isFuture = !!startDate && startDate > today();
  const fileRef = useRef<HTMLInputElement>(null);

  // a live draft, so the design step shows *their* cover
  const draft: Journal = useMemo(
    () => ({ ...createJournal({ id: 'draft', title: title || 'My Journey', subtitle, destination, startDate, endDate, author: myName, coverPhoto: cover, templateId }) }),
    [title, subtitle, destination, startDate, endDate, myName, cover, templateId],
  );
  const src = useMemo<Record<string, string>>(() => (cover ? { [cover.id]: coverUrl } : {}), [cover, coverUrl]);

  const canNext = step === 0 ? title.trim().length > 0 : true;

  async function finish() {
    setBusy(true);
    const t = templates.find(templateId);
    const j = createJournal({ title: title.trim(), subtitle, destination, startDate, endDate: endDate || undefined, author: myName || undefined, coverPhoto: cover, templateId });
    if (firstTitle.trim()) j.entries.push(createEntry(t, { title: firstTitle.trim(), date: startDate || today(), location: destination || undefined }));
    if (planning) {
      const amount = Number(budget.replace(/[, ]/g, '')) || undefined;
      j.plan = { budget: amount, currency: cur };
      if (user && toWishlist) {
        try {
          const blob = cover ? await fetch(await photoUrl(cover.ref)).then((r) => r.blob()) : undefined;
          j.plan.wishId = await saveTripWish(j, amount ?? 0, cur, blob);
        } catch (e) {
          alert(`The trip is saved, but it couldn't be added to your wishlist (${(e as Error).message}). Try again from your library.`);
        }
      }
    }
    await saveJournal(j);
    router.push(`/journal?id=${j.id}${j.entries[0] ? `&entry=${j.entries[0].id}` : ''}`);
  }

  async function pickCover(f?: File) {
    if (!f) return;
    setBusy(true);
    try {
      const p = await addPhoto(f);
      setCover(p);
      setCoverUrl(URL.createObjectURL(f));
    } catch (e) {
      alert(`Could not read that photo (${(e as Error).message}). HEIC photos may need to be exported as JPG first.`);
    } finally {
      setBusy(false);
    }
  }

  const next = () => (step < STEPS.length - 1 ? setStep(step + 1) : finish());

  return (
    <div className="wizard">
      <div className="steps">{STEPS.map((s, i) => <i key={s} className={i <= step ? 'on' : ''} />)}</div>
      <div className="eyebrow">Step {step + 1} of {STEPS.length} · {STEPS[step]}</div>

      <form key={step} className="fade-in" onSubmit={(e) => { e.preventDefault(); if (canNext) next(); }}>
        {step === 0 && (
          <>
            <h1 className="display">Name your journey.</h1>
            <p className="lead">Something you&apos;d print on the cover. You can change it later.</p>
            <input className="big-input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Highlands & Crater Lakes" style={{ marginTop: 26 }} />
            <span className="label">A subtitle (optional)</span>
            <input className="input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Three weekends around Addis Ababa" />
          </>
        )}
        {step === 1 && (
          <>
            <h1 className="display">When and where?</h1>
            <p className="lead">The destination appears as a small label on the cover and title page.</p>
            <span className="label">Destination</span>
            <input className="big-input" autoFocus value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Ethiopian Highlands" />
            <div className="grid2" style={{ marginTop: 8 }}>
              <div><span className="label">From</span><input className="input" type="date" value={startDate} onChange={(e) => { setStart(e.target.value); if (e.target.value > today()) setPlanning(true); }} /></div>
              <div><span className="label">To</span><input className="input" type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEnd(e.target.value)} /></div>
            </div>
            <div className={`plan-box ${planning ? 'on' : ''}`}>
              <label className="plan-toggle">
                <input type="checkbox" checked={planning} onChange={(e) => setPlanning(e.target.checked)} />
                <span><b>✈️ I&apos;m still planning this trip</b><small>{isFuture ? 'It starts in the future.' : 'Add a budget and save for it.'}</small></span>
              </label>
              {planning && (
                <>
                  <div className="grid2">
                    <div><span className="label">Budget</span><input className="input" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 45000" /></div>
                    <div><span className="label">Currency</span><select className="input" value={cur} onChange={(e) => setCur(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
                  </div>
                  {user ? (
                    <label className="plan-toggle small-toggle">
                      <input type="checkbox" checked={toWishlist} onChange={(e) => setToWishlist(e.target.checked)} />
                      <span>Add it to my wishlist, so I can save for it in MIZAN (and see it in Lifolio)</span>
                    </label>
                  ) : (
                    <p className="small muted" style={{ margin: 0 }}>Sign in (top right) to also put it on your wishlist in MIZAN and Lifolio.</p>
                  )}
                </>
              )}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <h1 className="display">Choose a cover photo.</h1>
            <p className="lead">Pick the one photo that says it all. Skip for now and the first photo you add will be used.</p>
            <div className="drop" style={{ marginTop: 26 }} onClick={() => fileRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pickCover(e.dataTransfer.files[0]); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {coverUrl ? <img src={coverUrl} alt="Cover" /> : busy ? 'Adding…' : <><span style={{ fontFamily: 'var(--serif)', fontSize: 26 }}>＋</span><span>Click or drop a photo</span></>}
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pickCover(e.target.files?.[0])} />
            {coverUrl && <button type="button" className="btn ghost small" style={{ marginTop: 10 }} onClick={() => fileRef.current?.click()}>Choose another</button>}
          </>
        )}
        {step === 3 && (
          <>
            <h1 className="display">Pick a book design.</h1>
            <p className="lead">This is your cover in each style. You can fine-tune fonts, colours and layouts in the editor.</p>
            <div className="tpl-pick" style={{ marginTop: 26 }}>
              {templates.all.map((t) => (
                <button type="button" key={t.id} className={`tpl-option ${t.id === templateId ? 'on' : ''}`} onClick={() => setTemplateId(t.id)}>
                  <div style={{ padding: '14px 30px 4px', background: 'linear-gradient(140deg,#EFE7DA,#E5DBCA)' }}>
                    <CoverThumb journal={draft} template={t} photoSrc={src} />
                  </div>
                  <div className="h3">{t.name}</div>
                  <p>{t.description}</p>
                </button>
              ))}
            </div>
          </>
        )}
        {step === 4 && (
          <>
            <h1 className="display">Start adding memories.</h1>
            <p className="lead">What&apos;s the first moment you want to remember? One title is enough. You&apos;ll write the story next.</p>
            <input className="big-input" autoFocus value={firstTitle} onChange={(e) => setFirstTitle(e.target.value)} placeholder="Sunrise on Entoto" style={{ marginTop: 26 }} />
          </>
        )}

        <div className="wizard-nav">
          {step > 0 && <button type="button" className="btn lg ghost" onClick={() => setStep(step - 1)}>← Back</button>}
          <span className="spacer" />
          {(step === 1 || step === 2) && <button type="button" className="btn lg ghost" onClick={next}>Skip</button>}
          <button type="submit" className="btn lg primary" disabled={!canNext || busy}>
            {step === STEPS.length - 1 ? (firstTitle.trim() ? 'Create journal & write' : 'Create journal') : 'Continue →'}
          </button>
        </div>
      </form>
    </div>
  );
}
