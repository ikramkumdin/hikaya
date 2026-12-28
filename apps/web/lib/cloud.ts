'use client';
/**
 * Keeps your journals in your account when you're signed in: users/{uid}/hikaya_journals, hikaya_templates, hikaya_photos.
 * This device keeps its own full copy (IndexedDB) and works offline; changes go both ways and the newest edit wins.
 * Photos are stored as JPEG text inside a Firestore document each (under 1 MB), so a journal can be opened on another device.
 */
import { useSyncExternalStore } from 'react';
import { collection, deleteDoc, doc, getDoc, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut as fbSignOut, type User } from 'firebase/auth';
import { isBuiltInPhoto, type BookTemplate, type Journal, type TripBook } from '@tj/core';
import { google, loadFirebase, why, type Fb } from './firebase';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { announce, deleteBookHere, getBook, listBooks, putBookHere, getJournal, getPhotoBlob, listCustomTemplates, listJournals, putJournalHere, putTemplateHere, deleteTemplateHere, removeJournalHere, sync } from './db';

type Tomb = { id: string; deleted: true; updatedAt: string };
/** available: this site is connected to Firebase, so you can sign in */
type State = { ready: boolean; available: boolean; user: User | null; syncing: number; error?: string; lastSync?: string; why?: string };
let state: State = { ready: false, available: false, user: null, syncing: 0 };
let auth: Auth | undefined, fs: Firestore | undefined;
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const useCloud = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);

let me: string | null = null;
let offs: Unsubscribe[] = [];
const report = (e: unknown) => set({ error: (e as { code?: string }).code ?? String(e) });
const col = (name: string) => collection(fs!, 'users', me!, name);
const ref = (name: string, id: string) => doc(fs!, 'users', me!, name, id);
const busy = async <T,>(p: Promise<T>) => { set({ syncing: state.syncing + 1 }); try { return await p; } finally { set({ syncing: state.syncing - 1, lastSync: new Date().toISOString() }); } };
const clean = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

/* ── signing in ── */
let started = false;
export function initCloud() {
  if (started) return;
  started = true;
  loadFirebase().then((fb: Fb | undefined) => {
    if (!fb) return set({ ready: true, available: false, why });
    ({ auth, fs } = fb);
    set({ available: true });
    onAuthStateChanged(fb.auth, (u) => {
      set({ user: u, ready: true, error: undefined });
      if (u) start(u.uid); else stop();
    });
  });
}
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export async function signIn() {
  if (!auth) return;
  try {
    if (standalone()) await signInWithRedirect(auth, google);
    else await signInWithPopup(auth, google);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'auth/popup-blocked') await signInWithRedirect(auth, google);
    else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') report(e);
  }
}
export const signOut = () => auth && fbSignOut(auth);

/* ── uploads ── */
const upKey = () => `hk-up:${me}`;
function uploaded(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(upKey()) ?? '[]') as string[]); } catch { return new Set(); }
}
function markUploaded(r: string) {
  const s = uploaded(); s.add(r);
  try { localStorage.setItem(upKey(), JSON.stringify([...s])); } catch { /* full or private mode: uploads again next time */ }
}
const LIMIT = 900_000;
async function toJpegText(blob: Blob): Promise<string> {
  const bmp = await createImageBitmap(blob);
  for (const [edge, q] of [[2000, 0.84], [1600, 0.8], [1280, 0.75], [1000, 0.7]] as const) {
    const s = Math.min(1, edge / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    c.width = c.height = 0;
    if (url.length <= LIMIT) { bmp.close(); return url; }
  }
  bmp.close();
  throw new Error('photo too big');
}
// each photo is uploaded once, one at a time, in the background (several trips can share the same photos)
const inFlight = new Map<string, Promise<void>>();
let uploadQueue: Promise<unknown> = Promise.resolve();
function uploadPhoto(r: string, blob?: Blob): Promise<void> {
  if (!me || isBuiltInPhoto(r) || uploaded().has(r)) return Promise.resolve();
  const running = inFlight.get(r);
  if (running) return running;
  const job = uploadQueue.then(async () => {
    if (!me || uploaded().has(r)) return;
    const b = blob ?? (await getPhotoBlob(r));
    if (!b) return;
    const data = await toJpegText(b);
    await setDoc(ref('hikaya_photos', r), { data, at: new Date().toISOString() });
    markUploaded(r);
  }).finally(() => inFlight.delete(r));
  inFlight.set(r, job);
  uploadQueue = job.catch(() => undefined);
  return job;
}
const photoRefs = (j: Journal) => [j.coverPhoto, ...j.entries.flatMap((e) => e.photos)].filter(Boolean).map((p) => p!.ref);

async function pushJournal(j: Journal) {
  if (!me || j.demo) return; // the demo journal stays on this device
  await busy((async () => {
    await setDoc(ref('hikaya_journals', j.id), clean(j));
    for (const r of photoRefs(j)) void uploadPhoto(r).catch(report);
  })().catch(report));
}

/* ── listening ── */
function start(uid: string) {
  stop();
  me = uid;
  let merged = false;
  let booksMerged = false;
  sync.journalSaved = (j) => void pushJournal(j);
  sync.journalDeleted = (id) => void setDoc(ref('hikaya_journals', id), { id, deleted: true, updatedAt: new Date().toISOString() } satisfies Tomb).catch(report);
  sync.templateSaved = (t) => void setDoc(ref('hikaya_templates', t.id), clean(t)).catch(report);
  sync.templateDeleted = (id) => void deleteDoc(ref('hikaya_templates', id)).catch(report);
  sync.photoAdded = (r, b) => void uploadPhoto(r, b).catch(report);
  sync.bookSaved = (b) => void (async () => { if (b.coverPhoto) await uploadPhoto(b.coverPhoto.ref).catch(report); await setDoc(ref('hikaya_books', b.id), clean(b)); })().catch(report);
  sync.bookDeleted = (id) => void setDoc(ref('hikaya_books', id), { id, deleted: true, updatedAt: new Date().toISOString() } satisfies Tomb).catch(report);
  sync.missingPhoto = async (r) => {
    try {
      const d = await getDoc(ref('hikaya_photos', r));
      const data = d.get('data') as string | undefined;
      return data ? await (await fetch(data)).blob() : undefined;
    } catch { return undefined; }
  };
  offs = [
    onSnapshot(col('hikaya_journals'), { includeMetadataChanges: true }, (snap) => {
      void busy((async () => {
        const remote = new Map<string, Journal | Tomb>();
        snap.forEach((d) => remote.set(d.id, d.data() as Journal | Tomb));
        let changed = false;
        for (const r of remote.values()) {
          const here = await getJournal(r.id);
          if ('deleted' in r) {
            if (here && here.updatedAt <= r.updatedAt) { await removeJournalHere(here); changed = true; }
          } else if (!here || here.updatedAt < r.updatedAt) {
            await putJournalHere(r); changed = true;
          }
        }
        // once the account has answered (not just this device's cache): send what's only here, or newer here
        if (!merged && !snap.metadata.fromCache) {
          merged = true;
          for (const j of await listJournals()) {
            const r = remote.get(j.id);
            if (!r || (!('deleted' in r) && r.updatedAt < j.updatedAt)) await pushJournal(j);
          }
        }
        if (changed) announce();
      })().catch(report));
    }, report),
    onSnapshot(col('hikaya_books'), { includeMetadataChanges: true }, (snap) => {
      void (async () => {
        const remote = new Map<string, TripBook | Tomb>();
        snap.forEach((d) => remote.set(d.id, d.data() as TripBook | Tomb));
        let changed = false;
        for (const r of remote.values()) {
          const here = await getBook(r.id);
          if ('deleted' in r) {
            if (here && here.updatedAt <= r.updatedAt) { await deleteBookHere(r.id); changed = true; }
          } else if (!here || here.updatedAt < r.updatedAt) { await putBookHere(r); changed = true; }
        }
        if (!booksMerged && !snap.metadata.fromCache) {
          booksMerged = true;
          for (const b of await listBooks()) {
            const r = remote.get(b.id);
            if (!r || (!('deleted' in r) && r.updatedAt < b.updatedAt)) await setDoc(ref('hikaya_books', b.id), clean(b));
          }
        }
        if (changed) announce();
      })().catch(report);
    }, report),
    onSnapshot(col('hikaya_templates'), (snap) => {
      void (async () => {
        const mine = new Map((await listCustomTemplates()).map((t) => [t.id, t]));
        for (const d of snap.docs) await putTemplateHere(d.data() as BookTemplate);
        // removed on another device
        for (const ch of snap.docChanges()) if (ch.type === 'removed' && mine.has(ch.doc.id)) await deleteTemplateHere(ch.doc.id);
        if (!snap.metadata.fromCache) for (const t of mine.values()) if (!snap.docs.some((d) => d.id === t.id)) await setDoc(ref('hikaya_templates', t.id), clean(t));
        announce();
      })().catch(report);
    }, report),
  ];
}
function stop() {
  offs.forEach((o) => o());
  offs = [];
  me = null;
  for (const k of Object.keys(sync) as (keyof typeof sync)[]) delete sync[k];
}

/* ── the wishlist shared with MIZAN and Lifolio (users/{uid}/wishes) ── */
export type TripWish = {
  id: string;
  name: string;
  price: number;
  currency: string;
  priority: 'low' | 'medium' | 'high';
  image?: string;
  note?: string;
  link?: string;
  status: 'want' | 'bought' | 'completed' | 'dropped';
  trip: { journalId: string; destination?: string; startDate?: string; endDate?: string };
  createdAt: string;
  updatedAt: string;
  goalId?: string;
  lf?: Record<string, unknown>;
};
export const signedIn = () => !!me;

/** Put a planned trip on your wishlist (or update it), so you can save for it in MIZAN and see it in Lifolio. Returns the wish id. */
export async function saveTripWish(j: Journal, budget: number, currency: string, cover?: Blob, done = false): Promise<string> {
  if (!me) throw new Error('Sign in first');
  const id = j.plan?.wishId ?? j.wishId ?? `trip_${j.id}`;
  const old = await getDoc(ref('wishes', id)).catch(() => undefined);
  const prev = old?.exists() ? (old.data() as TripWish) : undefined;
  const image = cover ? await small(cover) : prev?.image;
  const place = j.destination || j.title;
  const when = j.startDate ? new Date(j.startDate + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '';
  const w: TripWish = {
    ...(prev ?? {}),
    id,
    name: prev?.name ?? (done ? place : `Trip: ${place}`),
    price: budget,
    currency,
    priority: prev?.priority ?? 'medium',
    image,
    note: prev?.note ?? [done ? `A trip I took${when ? ` in ${when}` : ''}. The story is in Hikaya.` : `A trip I'm planning in Hikaya${when ? `, ${when}` : ''}.`, j.subtitle].filter(Boolean).join(' '),
    link: `${location.origin}/journal?id=${j.id}`,
    status: done ? 'completed' : prev?.status ?? 'want',
    ...(done ? { boughtOn: j.endDate || j.startDate || new Date().toISOString().slice(0, 10) } : {}),
    trip: { journalId: j.id, destination: j.destination, startDate: j.startDate, endDate: j.endDate },
    createdAt: prev?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(ref('wishes', id), clean(w));
  return id;
}
export async function getTripWish(id: string): Promise<TripWish | undefined> {
  if (!me) return undefined;
  const d = await getDoc(ref('wishes', id)).catch(() => undefined);
  return d?.exists() ? (d.data() as TripWish) : undefined;
}
async function small(blob: Blob) {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const url = c.toDataURL('image/jpeg', 0.8);
  return url.length < 350_000 ? url : undefined;
}

export async function setTripWishStatus(id: string, status: TripWish['status']) {
  if (!me) return;
  const w = await getTripWish(id);
  if (w) await setDoc(ref('wishes', id), clean({ ...w, status, boughtOn: status === 'completed' ? new Date().toISOString().slice(0, 10) : undefined, updatedAt: new Date().toISOString() }));
}
