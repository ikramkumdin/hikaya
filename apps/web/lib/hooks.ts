'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BUILT_IN_TEMPLATES, allPhotos, bookOfTrips, findTemplate, touch, type BookTemplate, type Journal, type TripBook } from '@tj/core';
import { bookCover, getBook, getJournal, listCustomTemplates, listJournals, photoUrls, saveBook, saveJournal } from './db';
import type { PhotoRef } from '@tj/core';

export function useTemplates() {
  const [custom, setCustom] = useState<BookTemplate[]>([]);
  const reload = useCallback(() => {
    listCustomTemplates().then(setCustom);
  }, []);
  useEffect(reload, [reload]);
  return { all: [...BUILT_IN_TEMPLATES, ...custom], custom, reload, find: (id: string) => findTemplate(id, custom) };
}

/** Load a journal and autosave every change (debounced). */
export function useJournal(id: string | null) {
  const [journal, setJournal] = useState<Journal | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Journal | null>(null);

  useEffect(() => {
    (id ? getJournal(id) : Promise.resolve(undefined)).then((j) => setJournal(j ?? null));
  }, [id]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current) {
      const j = pending.current;
      pending.current = null;
      await saveJournal(j);
      setSaving(false);
    }
  }, []);

  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      void flush();
    };
  }, [flush]);

  const update = useCallback(
    (fn: (j: Journal) => Journal) => {
      setJournal((prev) => {
        if (!prev) return prev;
        const next = touch(fn(prev));
        pending.current = next;
        setSaving(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void flush(), 400);
        return next;
      });
    },
    [flush],
  );

  return { journal, update, saving, flush };
}

/** Object URLs for every photo of a journal. */
export function usePhotoSrc(journal: Journal | null | undefined) {
  const [src, setSrc] = useState<Record<string, string>>({});
  const key = journal ? allPhotos(journal).map((p) => p.id + p.ref).join() : '';
  useEffect(() => {
    if (!journal) return;
    let live = true;
    photoUrls(allPhotos(journal)).then((s) => live && setSrc(s));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return src;
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function safeFileName(s: string) {
  return (s || 'travel-journal').replace(/[^\p{L}\p{N} _.-]+/gu, '').trim().replace(/\s+/g, ' ') || 'travel-journal';
}

/** A journal (several trips) as one book, rebuilt from its trips so their latest changes show. */
export function useTripBook(id: string | null) {
  const [book, setBook] = useState<TripBook | null | undefined>(undefined);
  const [trips, setTrips] = useState<Journal[]>([]);
  useEffect(() => {
    if (!id) return;
    const load = () => Promise.all([getBook(id), listJournals()]).then(([b, ts]) => { setBook(b ?? null); setTrips(ts); });
    load();
    window.addEventListener('hikaya:changed', load);
    return () => window.removeEventListener('hikaya:changed', load);
  }, [id]);
  const [cover, setCover] = useState<PhotoRef | undefined>();
  useEffect(() => { if (book) bookCover(book, trips).then((c) => setCover(c.photo)); }, [book, trips]);
  const journal = useMemo(() => (book ? { ...bookOfTrips(book, trips), coverPhoto: cover } : book), [book, trips, cover]);
  const save = useCallback(async (change: Partial<TripBook>) => {
    if (!book) return;
    const next = { ...book, ...change, updatedAt: new Date().toISOString() };
    setBook(next);
    await saveBook(next);
  }, [book]);
  const tripList = useMemo(() => (book ? book.tripIds.map((t) => trips.find((x) => x.id === t)).filter((x): x is Journal => !!x) : []), [book, trips]);
  return { book, journal, trips: tripList, save };
}
