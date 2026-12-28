'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { formatRange, type BookTemplate, type Journal } from '@tj/core';
import { photoUrl, saveJournal } from '@/lib/db';
import { getTripWish, saveTripWish, setTripWishStatus, signIn, useCloud, type TripWish } from '@/lib/cloud';
import { CoverThumb } from '@/components/CoverThumb';
import { Ic } from '@/components/Icons';

export const CURRENCIES = ['ETB', 'USD', 'EUR', 'GBP', 'SAR', 'AED'];
const MIZAN = 'https://mizan-blue-kappa.vercel.app/#/wishlist';
const daysTo = (d?: string) => (d ? Math.round((new Date(d + 'T12:00:00').getTime() - Date.now()) / 864e5) : undefined);
const money = (n: number, c: string) => `${Math.round(n).toLocaleString()} ${c}`;

/** Trips you're still planning, with a way to save for each one in MIZAN (the shared wishlist). */
export function TripPlans({ journals, covers, find, onChange }: { journals: Journal[]; covers: Record<string, Record<string, string>>; find: (id: string) => BookTemplate; onChange: () => void }) {
  const plans = journals.filter((j) => j.plan).sort((a, b) => (a.startDate ?? '9').localeCompare(b.startDate ?? '9'));
  if (!plans.length)
    return (
      <Link href="/new?plan=1" className="next-trip">
        <span className="next-trip-art" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 44c10-2 18-8 24-16s14-14 24-16" strokeDasharray="2 5" />
            <path d="M44 10l12 2-6 10" />
            <circle cx="12" cy="46" r="3.5" fill="currentColor" stroke="none" />
          </svg>
        </span>
        <span className="next-trip-copy">
          <span className="eyebrow">Your next journey</span>
          <b>Start the story before you leave</b>
          <small>Set the dates and a budget now. Saving for it happens in MIZAN.</small>
        </span>
        <span className="btn small primary next-trip-btn">Plan a trip</span>
      </Link>
    );
  return (
    <section className="lib-sec trips">
      <div className="sec-head">
        <h2><Ic n="pin" size={22} /> Trips I&apos;m planning</h2>
        <span className="sec-rule" />
        <Link className="sec-link" href="/new?plan=1"><Ic n="plus" size={14} /> Plan a trip <Ic n="arrow" size={14} /></Link>
      </div>
      <div className="trip-list">
        {plans.map((j) => <TripCard key={j.id} j={j} cover={covers[j.id] ?? {}} template={find(j.templateId)} onChange={onChange} />)}
      </div>
    </section>
  );
}

function TripCard({ j, cover, template, onChange }: { j: Journal; cover: Record<string, string>; template: BookTemplate; onChange: () => void }) {
  const { user, available } = useCloud();
  const [wish, setWish] = useState<TripWish | undefined>();
  const [edit, setEdit] = useState(false);
  const wishId = j.plan?.wishId;
  useEffect(() => {
    if (user && wishId) getTripWish(wishId).then(setWish);
  }, [user, wishId]);
  const days = daysTo(j.startDate);
  const plan = j.plan!;
  const cp = j.coverPhoto ?? j.entries.find((e) => e.photos.length)?.photos[0];
  const photo = cp ? cover[cp.id] : undefined;
  async function went() {
    if (!confirm(`Mark "${j.title}" as a trip you took? It stays in your library as a journal to fill with memories.`)) return;
    if (wishId && user) await setTripWishStatus(wishId, 'completed').catch(() => undefined);
    await saveJournal({ ...j, plan: undefined, updatedAt: new Date().toISOString() });
    onChange();
  }
  return (
    <article className="trip">
      <Link href={`/journal?id=${j.id}`} className="trip-cover">
        {photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" />
          : <CoverThumb journal={j} template={template} photoSrc={cover} />}
      </Link>
      <div className="trip-body">
        <Link href={`/journal?id=${j.id}`} className="trip-title">{j.title || 'Untitled trip'}</Link>
        {(j.subtitle || j.startDate) && <span className="trip-line"><Ic n="calendar" size={14} /> {[formatRange(j.startDate, j.endDate), j.subtitle].filter(Boolean).join(' · ')}</span>}
        {j.destination && <span className="trip-line"><Ic n="pin" size={14} /> {j.destination}</span>}
        <span className="trip-line">
          {days !== undefined && days >= 0 && <span className="trip-days">{days === 0 ? 'Today!' : `in ${days} day${days === 1 ? '' : 's'}`}</span>}
          <span className="trip-budget">{plan.budget ? <>Budget <b>{money(plan.budget, plan.currency ?? 'ETB')}</b></> : 'No budget yet'}</span>
        </span>
        {wishId && user ? (
          <span className="trip-wish"><Ic n="bookmark" size={14} /> {wish?.status === 'completed' ? 'Done' : 'On your wishlist'} · <a href={MIZAN} target="_blank" rel="noreferrer">Save in MIZAN</a></span>
        ) : null}
      </div>
      <div className="trip-btns">
        {available && !user && <button className="tb" onClick={signIn}><Ic n="bookmark" size={16} /> Sign in to save</button>}
        {user && !wishId && <button className="tb strong" onClick={() => setEdit(true)}><Ic n="bookmark" size={16} /> Save for this trip</button>}
        {(wishId || !available) && <button className="tb" onClick={() => setEdit(true)}><Ic n="pen" size={16} /> {plan.budget ? 'Edit budget' : 'Budget'}</button>}
        <button className="tb" onClick={went}><Ic n="eye" size={16} /> We went</button>
      </div>
      {edit && <PlanDialog j={j} close={() => setEdit(false)} done={(w) => { setWish(w); onChange(); }} />}
    </article>
  );
}

/** Set the budget and put the trip on the wishlist (MIZAN + Lifolio). */
export function PlanDialog({ j, close, done }: { j: Journal; close: () => void; done: (w?: TripWish) => void }) {
  const { user } = useCloud();
  const [budget, setBudget] = useState(j.plan?.budget ? String(j.plan.budget) : '');
  const [cur, setCur] = useState(j.plan?.currency ?? 'ETB');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function save() {
    setBusy(true);
    setErr('');
    try {
      const amount = Number(budget.replace(/[, ]/g, '')) || 0;
      let wishId = j.plan?.wishId;
      let w: TripWish | undefined;
      if (user) {
        const p = j.coverPhoto ?? j.entries.find((e) => e.photos.length)?.photos[0];
        const blob = p ? await fetch(await photoUrl(p.ref)).then((r) => r.blob()).catch(() => undefined) : undefined;
        wishId = await saveTripWish(j, amount, cur, blob);
        w = await getTripWish(wishId);
      }
      await saveJournal({ ...j, plan: { budget: amount || undefined, currency: cur, wishId }, updatedAt: new Date().toISOString() });
      done(w);
      close();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return createPortal(
    <div className="modal-back" onClick={close}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="plan-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="plan-title" className="h3" style={{ margin: 0 }}>Save for {j.destination || j.title}</h2>
        <p className="small muted" style={{ margin: 0 }}>
          {user
            ? 'This trip goes on your wishlist, shared with MIZAN and Lifolio. In MIZAN, tap "Save for this" to start a travel goal.'
            : 'Sign in to put this trip on your wishlist in MIZAN and Lifolio. For now the budget is kept with the trip.'}
        </p>
        <div className="grid2">
          <div><span className="label">How much will it cost?</span><input className="input" inputMode="decimal" autoFocus value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 45000" /></div>
          <div><span className="label">Currency</span><select className="input" value={cur} onChange={(e) => setCur(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
        </div>
        {err && <p className="small" style={{ color: 'var(--danger)', margin: 0 }}>{err}</p>}
        <div className="modal-actions">
          <button className="btn ghost" onClick={close}>Cancel</button>
          <span className="spacer" />
          <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : user ? (j.plan?.wishId ? 'Update wishlist' : 'Add to my wishlist') : 'Save budget'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
