'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import { use, useEffect, useMemo, useRef, useState } from 'react';
import { browser } from 'react-dom';
import Link from 'next/link';
import type { Map as MlMap, Marker as MlMarker, LngLatBoundsLike } from 'maplibre-gl';
import { isDemoJournal, type Journal, type JournalEntry } from '@tj/core';
import { listJournals, previewUrl, saveJournal } from '@/lib/db';
import { countryAt, formatCoords, known, lookup, parseCoords, type Spot } from '@/lib/geo';

type Pin = {
  key: string;
  journal: Journal;
  entry?: JournalEntry;
  title: string;
  lat: number;
  lon: number;
  country?: string;
  cc?: string;
  planned: boolean;
  /** placed from typed coordinates, so you can drag it to fix it */
  movable: boolean;
};

const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const COLORS = ['#C45E2C', '#2B8C7E', '#1D402E', '#E8913A', '#7A4E8A', '#2D7FC1', '#A5412E', '#6F8F5F'];
const REGIONS: { name: string; box: [[number, number], [number, number]] }[] = [
  { name: 'Africa', box: [[-18, -35], [52, 38]] },
  { name: 'Middle East', box: [[34, 12], [63, 42]] },
  { name: 'Europe', box: [[-25, 34], [45, 71]] },
  { name: 'Asia', box: [[60, -10], [150, 55]] },
  { name: 'North America', box: [[-168, 7], [-52, 72]] },
  { name: 'South America', box: [[-82, -56], [-34, 13]] },
  { name: 'Oceania', box: [[110, -48], [180, 0]] },
];
const inBox = (p: Pin, b: [[number, number], [number, number]]) => p.lon >= b[0][0] && p.lon <= b[1][0] && p.lat >= b[0][1] && p.lat <= b[1][1];
const where = (e: JournalEntry | undefined, j: Journal) => [e?.location, j.destination].filter(Boolean).join(', ');

/** A globe with a pin for every place in your journals. Zoom from the whole world down to a street. */
export default function MapScreen() {
  use(browser('Your journals are stored in this browser.'));
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<MlMarker[]>([]);
  const [journals, setJournals] = useState<Journal[] | null>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const [finding, setFinding] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const load = () => listJournals().then((js) => setJournals(js.filter((j) => !isDemoJournal(j))));
    load();
    window.addEventListener('hikaya:changed', load);
    return () => window.removeEventListener('hikaya:changed', load);
  }, []);

  // pins: typed coordinates first, then place names looked up one by one
  useEffect(() => {
    if (!journals) return;
    let live = true;
    (async () => {
      const out: Pin[] = [];
      const todo: { pin: Omit<Pin, 'lat' | 'lon'>; queries: string[] }[] = [];
      for (const j of journals) {
        const located = j.entries.filter((e) => e.coordinates || e.location);
        for (const e of located) {
          const base = { key: `${j.id}:${e.id}`, journal: j, entry: e, title: e.title || e.location || j.title, planned: !!j.plan };
          const c = parseCoords(e.coordinates);
          if (c) out.push({ ...base, ...c, movable: true });
          else todo.push({ pin: { ...base, movable: false }, queries: [where(e, j), e.location!].filter((q, i, a) => q && a.indexOf(q) === i) });
        }
        if (!located.length && j.destination) todo.push({ pin: { key: j.id, journal: j, title: j.title, planned: !!j.plan, movable: false }, queries: [j.destination] });
      }
      // already looked up before: show at once
      const rest: typeof todo = [];
      for (const t of todo) {
        const hit = t.queries.map(known).find((h) => h);
        if (hit) out.push({ ...t.pin, ...hit });
        else rest.push(t);
      }
      if (!live) return;
      setPins([...out]);
      setFinding(rest.length);
      for (const t of rest) {
        let spot: Spot | null = null;
        for (const q of t.queries) if ((spot = await lookup(q))) break;
        if (!live) return;
        if (spot) out.push({ ...t.pin, ...spot });
        setPins([...out]);
        setFinding((n) => n - 1);
      }
      // countries for pins you placed yourself
      for (const p of out.filter((p) => !p.country)) {
        const c = await countryAt(p.lat, p.lon);
        if (!live) return;
        if (c) { Object.assign(p, c); setPins([...out]); }
      }
    })();
    return () => { live = false; };
  }, [journals]);

  // the globe
  useEffect(() => {
    let gone = false;
    (async () => {
      const ml = await import('maplibre-gl');
      if (gone || !box.current) return;
      // the map draws in a background worker; its file is copied to /maplibre at build time
      ml.setWorkerUrl(`${location.origin}/maplibre/maplibre-gl-worker.mjs?v=${ml.getVersion()}`);
      const m = new ml.Map({ container: box.current, style: STYLE, center: [39.5, 9], zoom: 1.6, attributionControl: { compact: true } });
      m.addControl(new ml.NavigationControl({ visualizePitch: false }), 'top-right');
      m.on('style.load', () => { m.setProjection({ type: 'globe' }); setReady(true); });
      let drawn = false;
      m.on('data', (e) => { if (e.dataType === 'source' && (e as { tile?: unknown }).tile) drawn = true; });
      m.on('error', (e) => { if (!drawn && String(e.error?.message ?? '').match(/fetch|network|load|worker/i)) setFailed(true); });
      m.on('idle', () => setFailed(false));
      map.current = m;
    })().catch(() => setFailed(true));
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, []);

  // markers
  const colorOf = useMemo(() => {
    const ids = [...new Set(pins.map((p) => p.journal.id))];
    return (id: string) => COLORS[ids.indexOf(id) % COLORS.length];
  }, [pins]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    let gone = false;
    (async () => {
      const ml = await import('maplibre-gl');
      if (gone) return;
      markers.current.forEach((k) => k.remove());
      markers.current = pins.map((p) => {
        const el = document.createElement('button');
        el.className = `pin ${p.planned ? 'planned' : ''}`;
        el.style.setProperty('--c', colorOf(p.journal.id));
        el.setAttribute('aria-label', `${p.title}, ${p.journal.title}`);
        const pop = new ml.Popup({ offset: 16, closeButton: false, maxWidth: '260px' }).setDOMContent(popup(p));
        const k = new ml.Marker({ element: el, draggable: p.movable || !!p.entry, anchor: 'bottom' }).setLngLat([p.lon, p.lat]).setPopup(pop).addTo(m);
        if (p.entry) k.on('dragend', async () => {
          const at = k.getLngLat();
          if (!confirm(`Put "${p.title}" here? This saves the spot in the memory.`)) { k.setLngLat([p.lon, p.lat]); return; }
          const j = p.journal;
          await saveJournal({ ...j, entries: j.entries.map((e) => (e.id === p.entry!.id ? { ...e, coordinates: formatCoords(at.lat, at.lng) } : e)), updatedAt: new Date().toISOString() });
          setJournals((await listJournals()).filter((x) => !isDemoJournal(x)));
        });
        return k;
      });
    })();
    return () => { gone = true; };
  }, [pins, ready, colorOf]);

  const countries = useMemo(() => {
    const by = new Map<string, Pin[]>();
    for (const p of pins) if (p.country) by.set(p.country, [...(by.get(p.country) ?? []), p]);
    return [...by.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [pins]);
  const regions = REGIONS.filter((r) => pins.some((p) => inBox(p, r.box)));
  const places = new Set(pins.map((p) => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`)).size;
  const trips = new Set(pins.filter((p) => !p.planned).map((p) => p.journal.id)).size;

  function fit(list: Pin[] | [[number, number], [number, number]], maxZoom = 7) {
    const m = map.current;
    if (!m) return;
    let b: LngLatBoundsLike;
    if (Array.isArray(list[0])) b = list as [[number, number], [number, number]];
    else {
      const ps = list as Pin[];
      if (!ps.length) return;
      const lons = ps.map((p) => p.lon), lats = ps.map((p) => p.lat);
      b = [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
    }
    m.fitBounds(b, { padding: 60, maxZoom, duration: 1600 });
  }

  return (
    <div className="map-page">
      <div ref={box} className="map-box" />
      <div className="map-panel">
        <div className="eyebrow">Everywhere I&apos;ve been</div>
        <div className="map-stats">
          <span><b>{places}</b> places</span>
          <span><b>{countries.length}</b> {countries.length === 1 ? 'country' : 'countries'}</span>
          <span><b>{trips}</b> {trips === 1 ? 'journey' : 'journeys'}</span>
        </div>
        <div className="map-chips">
          <button className="chip-btn" onClick={() => map.current?.flyTo({ center: [39.5, 9], zoom: 1.4, duration: 1600 })}>🌍 World</button>
          {pins.length > 0 && <button className="chip-btn" onClick={() => fit(pins, 9)}>📍 All my places</button>}
          {regions.map((r) => <button key={r.name} className="chip-btn" onClick={() => fit(r.box, 4)}>{r.name}</button>)}
          {countries.map(([c, ps]) => <button key={c} className="chip-btn" onClick={() => fit(ps.length > 1 ? ps : [{ ...ps[0], lat: ps[0].lat - 2, lon: ps[0].lon - 2 }, { ...ps[0], lat: ps[0].lat + 2, lon: ps[0].lon + 2 }], 9)}>{flag(ps[0].cc)} {c} <small>{ps.length}</small></button>)}
        </div>
        <p className="tiny map-note">
          {failed ? 'The map couldn’t load. Check your internet connection.' : finding > 0 ? `Finding ${finding} more place${finding === 1 ? '' : 's'}…` : journals && !pins.length ? 'No places yet. Add a location to your memories and they appear here.' : 'Tap a pin to see the memory. Drag a pin to fix where it is. Dashed pins are trips you’re planning.'}
        </p>
        {journals && !pins.length && <Link href="/" className="btn small">Go to your journals</Link>}
      </div>
    </div>
  );
}

function popup(p: Pin) {
  const el = document.createElement('div');
  el.className = 'pin-pop';
  const photo = p.entry?.photos[0] ?? p.journal.coverPhoto;
  if (photo) {
    const img = document.createElement('img');
    img.alt = '';
    previewUrl(photo.ref).then((u) => { img.src = u; });
    el.append(img);
  }
  const b = document.createElement('b');
  b.textContent = p.title;
  const s = document.createElement('small');
  s.textContent = [p.journal.title, p.entry?.date, p.planned ? 'planned' : ''].filter(Boolean).join(' · ');
  const a = document.createElement('a');
  a.href = `/journal?id=${p.journal.id}${p.entry ? `&entry=${p.entry.id}` : ''}`;
  a.textContent = p.planned ? 'Open the plan' : 'Open the memory';
  el.append(b, s, a);
  return el;
}
const flag = (cc?: string) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '🏳️');
