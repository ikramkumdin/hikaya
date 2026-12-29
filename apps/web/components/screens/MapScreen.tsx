'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import { use, useEffect, useMemo, useRef, useState } from 'react';
import { browser } from 'react-dom';
import Link from 'next/link';
import type { Map as MlMap, Marker as MlMarker, LngLatBoundsLike, StyleSpecification } from 'maplibre-gl';
import { isDemoJournal, type Journal, type JournalEntry } from '@tj/core';
import { listJournals, newestFirst, photoUrl, previewUrl, saveJournal } from '@/lib/db';
import { countryAt, formatCoords, known, lookup, parseCoords, type Spot } from '@/lib/geo';
import { Ic } from '@/components/Icons';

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

/** Two looks: the Earth from space (Sentinel-2 cloudless by EOX, with borders and place names on top), or a street map. */
const OMT = 'https://tiles.openfreemap.org/planet';
const SATELLITE: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  // the blue glow around the globe (outside it the page's starry sky shows through)
  sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] },
  sources: {
    earth: {
      type: 'raster', tileSize: 256, maxzoom: 15,
      tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg'],
      attribution: '<a href="https://s2maps.eu" target="_blank" rel="noreferrer">Sentinel-2 cloudless – s2maps.eu by EOX IT Services GmbH</a> (contains modified Copernicus Sentinel data 2020)',
    },
    omt: { type: 'vector', url: OMT, attribution: '© OpenMapTiles © OpenStreetMap contributors' },
  },
  layers: [
    { id: 'space', type: 'background', paint: { 'background-color': '#0d2233' } },
    { id: 'earth', type: 'raster', source: 'earth', paint: { 'raster-saturation': 0.08, 'raster-contrast': 0.05 } },
    { id: 'borders', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': 'rgba(255,255,255,.55)', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 6, 1.4] } },
    { id: 'regions', type: 'line', source: 'omt', 'source-layer': 'boundary', minzoom: 4, filter: ['==', ['get', 'admin_level'], 4], paint: { 'line-color': 'rgba(255,255,255,.3)', 'line-width': 0.7, 'line-dasharray': [2, 2] } },
    { id: 'countries', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 2.5, maxzoom: 7, filter: ['==', ['get', 'class'], 'country'], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-transform': 'uppercase', 'text-letter-spacing': 0.12 }, paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(0,0,0,.6)', 'text-halo-width': 1.2 } },
    { id: 'towns', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 5, filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 5, 11, 10, 14] }, paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(0,0,0,.65)', 'text-halo-width': 1.2 } },
  ],
};
const STREETS = 'https://tiles.openfreemap.org/styles/liberty';
const COLORS = ['#E8742C', '#2B8C7E', '#F2B33D', '#D9534F', '#7A4E8A', '#2D7FC1', '#A5412E', '#6F8F5F'];
const AFRICA: [[number, number], [number, number]] = [[-18, -35], [52, 38]];
/** the zoom at which the whole globe fills about 80% of the map's height */
const worldZoom = (el: HTMLElement | null) => Math.max(0.6, 1.5 + Math.log2((0.8 * Math.min(el?.clientHeight ?? 700, (el?.clientWidth ?? 900) * 0.95)) / 405));
/**
 * Real trips only. A trip that is really several trips put together (it has title pages, or most of its memories are also
 * in other trips) stays off the map, so places aren't shown twice and it isn't counted as a journey.
 */
function ownTrips(all: Journal[]) {
  const list = all.filter((j) => !isDemoJournal(j));
  const key = (e: JournalEntry) => `${e.date ?? ''}|${e.title.trim().toLowerCase()}`;
  return list.filter((j) => {
    if (j.entries.some((e) => e.titlePage)) return false;
    const others = new Set(list.filter((o) => o.id !== j.id && o.entries.length < j.entries.length).flatMap((o) => o.entries.map(key)));
    const shared = j.entries.filter((e) => others.has(key(e))).length;
    return !(j.entries.length > 1 && shared >= j.entries.length / 2);
  });
}
/**
 * Ways to look a place up, from most to least exact: "Lake Langano & Lake Abijatta, Oromia" also tries
 * "Lake Langano, Oromia", "Lake Langano", "Lake Abijatta"…; "Bishoftu (Debre Zeyit)" also tries "Debre Zeyit".
 */
function queriesFor(location: string, destination?: string): string[] {
  const tidy = (t: string) => t.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '');
  // words around a place that aren't part of its name: "Near Menagesha, west of Addis Ababa", "3 days trip to Omo", "Kembata highlands"
  const plain = (t: string) => tidy(t
    .replace(/\b\d+\s*(?:days?|nights?|weeks?)\b/gi, ' ')
    .replace(/\b(?:trip|journey|visit|weekend|tour|holiday|vacation)\s+(?:to|in|at|around)\b/gi, ' ')
    .replace(/\b(?:near|around|outside|close to|just)\b/gi, ' ')
    .replace(/\b(?:north|south|east|west|northern|southern|eastern|western|central)(?:\s*-?\s*(?:east|west))?\s+of\b/gi, ' ')
    .replace(/\b(?:highlands?|lowlands?|area|region|surroundings|countryside)\b/gi, ' '));
  const loc = plain(location);
  const inner = [...loc.matchAll(/\(([^)]+)\)/g)].map((m) => tidy(m[1]));
  const bare = tidy(loc.replace(/\([^)]*\)/g, ''));
  const segs = bare.split(',').map(tidy).filter(Boolean);
  const region = segs.length > 1 ? segs.at(-1) : undefined;
  const parts = segs[0] ? segs[0].split(/\s*(?:&|\/|;|\+|·|\band\b)\s*/i).map(tidy).filter((x) => x.length > 2) : [];
  const dest = destination ? plain(destination) : undefined;
  const out = [
    dest && !loc.toLowerCase().includes(dest.toLowerCase()) ? `${bare}, ${dest}` : '',
    bare,
    ...parts.flatMap((x) => [region ? `${x}, ${region}` : '', dest && dest !== x ? `${x}, ${dest}` : '', x]),
    ...inner,
    segs[0] ?? '',
    ...segs.slice(1),
    region ?? '',
  ];
  return [...new Set(out.filter((q) => q && q.length > 2))].slice(0, 10);
}
const flag = (cc?: string) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '🏳️');
const daysOf = (j: Journal) => (j.startDate && j.endDate ? Math.round((Date.parse(j.endDate) - Date.parse(j.startDate)) / 864e5) + 1 : new Set(j.entries.map((e) => e.date).filter(Boolean)).size);
const TAGLINES: Record<string, string> = { Ethiopia: 'A land of timeless beauty', Kenya: 'Where the wild runs free', Tanzania: 'Islands, spice and plains', 'United Arab Emirates': 'Desert and skyline' };

/** A globe with a pin for every place in your trips. Zoom from the whole world down to a street. */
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
    // real trips only: not the demo, not trips kept only inside a journal, and not trips made by putting several together (they have title pages)
    const load = () => listJournals().then((js) => setJournals(ownTrips(js)));
    load();
    window.addEventListener('hikaya:changed', load);
    return () => window.removeEventListener('hikaya:changed', load);
  }, []);

  const [missing, setMissing] = useState<Pin[]>([]);
  const [placing, setPlacing] = useState<Pin | null>(null);
  useEffect(() => {
    const m = map.current;
    if (!m || !placing) return;
    m.getCanvas().style.cursor = 'crosshair';
    const pick = async (e: { lngLat: { lat: number; lng: number } }) => {
      const where = formatCoords(e.lngLat.lat, e.lngLat.lng);
      const j = (await listJournals()).find((x) => x.id === placing.journal.id);
      if (j) {
        const next = placing.entry
          ? { ...j, entries: j.entries.map((x) => (x.id === placing.entry!.id ? { ...x, coordinates: where } : x)) }
          : { ...j, coordinates: where };
        await saveJournal({ ...next, updatedAt: new Date().toISOString() });
      }
      setPlacing(null);
      setJournals(ownTrips(await listJournals()));
    };
    m.once('click', pick);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setPlacing(null);
    window.addEventListener('keydown', key);
    return () => { m.off('click', pick); m.getCanvas().style.cursor = ''; window.removeEventListener('keydown', key); };
  }, [placing]);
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
          else todo.push({ pin: { ...base, movable: false }, queries: [...new Set([...queriesFor(e.location!, j.destination), ...(j.destination ? queriesFor(j.destination) : [])])] });
        }
        if (!located.length) {
          const mine = parseCoords(j.coordinates);
          if (mine) out.push({ key: j.id, journal: j, title: j.title, planned: !!j.plan, movable: true, ...mine });
          else if (j.destination || j.title) todo.push({ pin: { key: j.id, journal: j, title: j.title, planned: !!j.plan, movable: false }, queries: [...new Set([...(j.destination ? queriesFor(j.destination) : []), ...queriesFor(j.title)])] });
        }
      }
      // already looked up before: show at once
      const rest: typeof todo = [];
      for (const t of todo) {
        const hit = t.queries.map((q) => known(q)).find((h) => h);
        if (hit) out.push({ ...t.pin, ...hit });
        else rest.push(t);
      }
      if (!live) return;
      setPins([...out]);
      setFinding(rest.length);
      setMissing([]);
      const lost: Pin[] = [];
      for (const t of rest) {
        let spot: Spot | null = null;
        for (const q of t.queries) if ((spot = await lookup(q))) break;
        if (!live) return;
        if (spot) out.push({ ...t.pin, ...spot });
        else lost.push({ ...t.pin, lat: 0, lon: 0 });
        setPins([...out]);
        setMissing([...lost]);
        setFinding((n) => n - 1);
      }
      // A name that also exists elsewhere ("Mogle", "Doho"…) can land in the wrong country. Check each pin against the
      // rest of its trip, or (for a one-place trip) against where nearly all your trips are, and look it up again there.
      const all = out.filter((p) => p.cc).map((p) => p.cc!);
      const rank = (list: string[]) => { const n = new Map<string, number>(); list.forEach((c) => n.set(c, (n.get(c) ?? 0) + 1)); return [...n.entries()].sort((a, b) => b[1] - a[1]); };
      const top = (list: string[]) => rank(list)[0];
      // your home country: clearly the most common one (ahead of the next, and at least 40% of places)
      const r = rank(all);
      const home = r[0] && r[0][1] >= all.length * 0.4 && r[0][1] > (r[1]?.[1] ?? 0) ? r[0] : undefined;
      const byTrip = new Map<string, Pin[]>();
      out.forEach((p) => byTrip.set(p.journal.id, [...(byTrip.get(p.journal.id) ?? []), p]));
      for (const [tripId, ps] of byTrip) {
        const own = top(ps.filter((p) => p.cc).map((p) => p.cc!));
        const expect = own && own[1] > ps.length / 2 && ps.length > 1 ? own[0] : home?.[0];
        if (!expect) continue;
        for (const p of ps) {
          if (!p.cc || p.cc === expect || p.movable) continue;
          const t = todo.find((x) => x.pin.key === p.key);
          let again: Spot | null = null;
          for (const q of t?.queries ?? []) if ((again = await lookup(q, expect))) break;
          if (!live) return;
          if (again) { Object.assign(p, again); setPins([...out]); }
        }
        void tripId;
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
  const [mode, setMode] = useState<'3d' | '2d'>('3d');
  const [look, setLook] = useState<'satellite' | 'streets'>('satellite');
  const modeRef = useRef<'3d' | '2d'>('3d');
  const pickMode = (m: '3d' | '2d') => { modeRef.current = m; setMode(m); };
  useEffect(() => {
    let gone = false;
    (async () => {
      const ml = await import('maplibre-gl');
      if (gone || !box.current) return;
      // the map draws in a background worker; its file is copied to /maplibre at build time
      ml.setWorkerUrl(`${location.origin}/maplibre/maplibre-gl-worker.mjs?v=${ml.getVersion()}`);
      const m = new ml.Map({ container: box.current, style: SATELLITE, center: [30, 12], zoom: worldZoom(box.current), attributionControl: { compact: true }, canvasContextAttributes: { antialias: true } });
      m.on('style.load', () => { m.setProjection({ type: modeRef.current === '3d' ? 'globe' : 'mercator' }); setReady(true); });
      let drawn = false;
      m.on('data', (e) => { if (e.dataType === 'source' && (e as { tile?: unknown }).tile) drawn = true; });
      m.on('error', (e) => { if (!drawn && String(e.error?.message ?? '').match(/fetch|network|load|worker/i)) setFailed(true); });
      m.on('idle', () => setFailed(false));
      map.current = m;
    })().catch(() => setFailed(true));
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => { map.current?.setProjection({ type: mode === '3d' ? 'globe' : 'mercator' }); }, [mode]);
  function switchLook() {
    const m = map.current; if (!m) return;
    const next = look === 'satellite' ? 'streets' : 'satellite';
    setLook(next);
    m.setStyle(next === 'satellite' ? SATELLITE : STREETS);
  }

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
        el.append(Object.assign(document.createElement('i'), { className: 'pin-ring' }));
        const pop = new ml.Popup({ offset: 30, closeButton: false, maxWidth: '280px', className: 'pin-popup' }).setDOMContent(popup(p));
        const k = new ml.Marker({ element: el, draggable: !!p.entry || p.movable, anchor: 'bottom' }).setLngLat([p.lon, p.lat]).setPopup(pop).addTo(m);
        if (p.entry || p.movable) k.on('dragend', async () => {
          const at = k.getLngLat();
          if (!confirm(`Put "${p.title}" here? This saves the spot${p.entry ? ' in the memory' : ' for the trip'}.`)) { k.setLngLat([p.lon, p.lat]); return; }
          const j = p.journal;
          const spot = formatCoords(at.lat, at.lng);
          await saveJournal({ ...(p.entry ? { ...j, entries: j.entries.map((e) => (e.id === p.entry!.id ? { ...e, coordinates: spot } : e)) } : { ...j, coordinates: spot }), updatedAt: new Date().toISOString() });
          setJournals(ownTrips(await listJournals()));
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
  // counted from your trips (not only the places found on the map yet)
  const went = (journals ?? []).filter((j) => !j.plan);
  const places = new Set(went.flatMap((j) => (j.entries.some((e) => e.location) ? j.entries.map((e) => e.location) : [j.destination]).filter(Boolean).map((l) => l!.trim().toLowerCase()))).size;
  const planned = (journals ?? []).filter((j) => j.plan).length;
  const trips = useMemo(() => {
    const seen = new Map<string, { j: Journal; ps: Pin[] }>();
    for (const p of pins) { const t = seen.get(p.journal.id) ?? { j: p.journal, ps: [] }; t.ps.push(p); seen.set(p.journal.id, t); }
    return [...seen.values()].sort((a, b) => newestFirst(a.j, b.j));
  }, [pins]);
  const taken = went.length;

  // trip covers, for the memories list and the featured country
  const [covers, setCovers] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    (async () => {
      const out: Record<string, string> = {};
      for (const { j } of trips) {
        const ph = j.coverPhoto ?? j.entries.find((e) => e.photos.length)?.photos[0];
        if (ph) out[j.id] = await previewUrl(ph.ref).catch(() => '') || (await photoUrl(ph.ref));
      }
      if (live) setCovers(out);
    })();
    return () => { live = false; };
  }, [trips]);

  const [region, setRegion] = useState<'world' | 'africa' | 'mine' | string>('world');
  const [tip, setTip] = useState(() => { try { return localStorage.getItem('hk-map-tip') !== 'off'; } catch { return true; } });
  function fit(list: Pin[] | [[number, number], [number, number]], maxZoom = 7) {
    const m = map.current;
    if (!m) return;
    let b: LngLatBoundsLike;
    if (Array.isArray(list[0])) b = list as [[number, number], [number, number]];
    else {
      const ps = list as Pin[];
      if (!ps.length) return;
      const lons = ps.map((p) => p.lon), lats = ps.map((p) => p.lat);
      const pad = ps.length === 1 ? 1.5 : 0;
      b = [[Math.min(...lons) - pad, Math.min(...lats) - pad], [Math.max(...lons) + pad, Math.max(...lats) + pad]];
    }
    m.fitBounds(b, { padding: { top: 80, bottom: 80, left: window.innerWidth > 900 ? 520 : 40, right: 80 }, maxZoom, duration: 1800 });
  }
  const go = (r: typeof region) => {
    setRegion(r);
    if (r === 'world') map.current?.flyTo({ center: [30, 12], zoom: worldZoom(box.current), duration: 1800 });
    else if (r === 'africa') fit(AFRICA, 4);
    else if (r === 'mine') fit(pins, 9);
    else fit(countries.find(([c]) => c === r)?.[1] ?? [], 8);
  };
  const featured = countries[0];
  const featuredCover = featured ? featured[1].map((p) => covers[p.journal.id]).find(Boolean) : undefined;

  return (
    <div className={`map-page look-${look}`}>
      <div className="map-sky" aria-hidden="true" />
      <i className="map-art map-art-l" aria-hidden="true" />
      <i className="map-art map-art-r" aria-hidden="true" />
      <div ref={box} className="map-box" />

      <aside className="map-panel">
        <div className="mp-stats">
          <div className="eyebrow">Your journey stats</div>
          <div className="mp-nums">
            <span><b>{places}</b>{places === 1 ? 'Place' : 'Places'}</span>
            <span><b>{countries.length}</b>{countries.length === 1 ? 'Country' : 'Countries'}</span>
            <span><b>{taken}</b>{taken === 1 ? 'Journey' : 'Journeys'}{planned > 0 && <small>+{planned} planned</small>}</span>
          </div>
          {finding > 0 && <p className="mp-finding">Finding {finding} place{finding === 1 ? '' : 's'} on the map…</p>}
        </div>
        <div className="mp-body">
          <div className="mp-chips">
            <button className={region === 'world' ? 'on' : ''} onClick={() => go('world')}><Ic n="globe" size={18} /> World</button>
            <button className={region === 'africa' ? 'on' : ''} onClick={() => go('africa')}><Ic n="africa" size={18} /> Africa</button>
            {pins.length > 0 && <button className={region === 'mine' ? 'on' : ''} onClick={() => go('mine')}><Ic n="pin" size={18} /> My places</button>}
          </div>
          {countries.length > 0 && (
            <label className="mp-country">
              <span className="mp-flag">{flag(countries.find(([c]) => c === region)?.[1][0].cc ?? featured?.[1][0].cc)}</span>
              <select value={countries.some(([c]) => c === region) ? region : ''} onChange={(e) => e.target.value && go(e.target.value)} aria-label="Go to a country">
                <option value="">{countries.length === 1 ? countries[0][0] : 'Choose a country'}</option>
                {countries.map(([c, ps]) => <option key={c} value={c}>{c} ({ps.length})</option>)}
              </select>
            </label>
          )}
          {tip && (
            <div className="mp-tip">
              <Ic n="bulb" size={20} />
              <p>{failed ? 'The map couldn’t load. Check your internet connection.' : finding > 0 ? `Finding ${finding} more place${finding === 1 ? '' : 's'}…` : 'Click a pin to see your memory. Drag a pin to move it, or add a place to a memory and it appears here.'}</p>
              <button aria-label="Hide this tip" onClick={() => { setTip(false); try { localStorage.setItem('hk-map-tip', 'off'); } catch { /* fine */ } }}><Ic n="close" size={16} /></button>
            </div>
          )}
          {missing.length > 0 && finding === 0 && (
            <details className="mp-missing">
              <summary>{missing.length} place{missing.length === 1 ? '' : 's'} not on the map yet</summary>
              <p>The map couldn&apos;t find these names. Tap <b>Place it</b>, then tap the spot on the map. Or open the memory and write the place more simply (for example “Sebeta” or “Durame”).</p>
              <ul>{missing.map((m) => (
                <li key={m.key}>
                  <span><Link href={`/journal?id=${m.journal.id}${m.entry ? `&entry=${m.entry.id}` : ''}`}>{m.entry?.location || m.journal.destination || m.journal.title}</Link><small>{m.journal.title}</small></span>
                  <button className="mp-place" onClick={() => { setPlacing(m); if (window.innerWidth < 760) window.scrollTo(0, 0); }}><Ic n="pin" size={14} /> Place it</button>
                </li>
              ))}</ul>
            </details>
          )}
          <div className="mp-head"><h2><Ic n="image" size={20} /> My memories</h2><Link href="/">View all <Ic n="arrow" size={14} /></Link></div>
          <ul className="mp-list">
            {trips.map(({ j, ps }) => {
              const d = daysOf(j);
              return (
                <li key={j.id}>
                  <button className="mp-trip" onClick={() => { setRegion(''); fit(ps, 9); }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <span className="mp-thumb">{covers[j.id] ? <img src={covers[j.id]} alt="" /> : <Ic n="pin" size={22} />}</span>
                    <span className="mp-info">
                      <b>{j.title || 'Untitled trip'}{j.plan && <em> · planned</em>}</b>
                      <small><Ic n="calendar" size={13} /> {d > 0 ? `${d} ${d === 1 ? 'day' : 'days'}` : `${j.entries.length} memories`}{j.destination ? ` • ${j.destination}` : ''}</small>
                      {ps[0]?.country && <small><Ic n="pin" size={13} /> {[...new Set(ps.map((p) => p.country).filter(Boolean))].join(', ')}</small>}
                    </span>
                    <Ic n="chevron" size={16} />
                  </button>
                </li>
              );
            })}
            {journals && !trips.length && <li className="muted small" style={{ padding: 10 }}>No places yet. Add a location to your memories and they appear here.</li>}
          </ul>
        </div>
      </aside>

      {placing && (
        <div className="map-placing" role="status">
          <Ic n="pin" size={18} /><span>Tap where <b>{placing.entry?.location || placing.journal.destination || placing.journal.title}</b> is. Zoom in first for a closer spot.</span>
          <button onClick={() => setPlacing(null)}>Cancel</button>
        </div>
      )}
      <div className="map-tools">
        <div className="mt-seg" role="group" aria-label="Globe or flat map">
          <button className={mode === '3d' ? 'on' : ''} onClick={() => pickMode('3d')}><Ic n="globe" size={18} /> 3D</button>
          <button className={mode === '2d' ? 'on' : ''} onClick={() => pickMode('2d')}>2D</button>
        </div>
        <div className="mt-zoom">
          <button aria-label="Zoom in" onClick={() => map.current?.zoomIn()}><Ic n="plus" size={20} /></button>
          <button aria-label="Zoom out" onClick={() => map.current?.zoomOut()}><span className="minus" /></button>
          <button aria-label="Show all my places" onClick={() => go(pins.length ? 'mine' : 'world')}><Ic n="locate" size={18} /></button>
        </div>
        <button className="mt-layers" aria-label={look === 'satellite' ? 'Switch to street map' : 'Switch to satellite'} title={look === 'satellite' ? 'Street map' : 'Satellite'} onClick={switchLook}><Ic n="layers" size={20} /></button>
      </div>

      <div className="map-motto"><span className="mm-ic"><Ic n="locate" size={22} /></span><p>Explore the world,<br />one story at a time.</p><i /></div>
      {featured && (
        <button className="map-feature" onClick={() => go(featured[0])} style={featuredCover ? { backgroundImage: `linear-gradient(to top, rgba(0,0,0,.6), transparent 70%), url(${featuredCover})` } : undefined}>
          <span><b>{featured[0]}</b><em>{TAGLINES[featured[0]] ?? `${featured[1].length} place${featured[1].length === 1 ? '' : 's'} you've been`}</em></span>
          <span className="mf-go"><Ic n="arrow" size={20} /></span>
        </button>
      )}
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
  const body = document.createElement('span');
  const b = document.createElement('b');
  b.textContent = p.title;
  const s = document.createElement('small');
  s.textContent = [p.journal.title !== p.title ? p.journal.title : '', p.entry?.date, p.planned ? 'planned' : ''].filter(Boolean).join(' · ');
  body.append(b, s);
  const a = document.createElement('a');
  a.href = `/journal?id=${p.journal.id}${p.entry ? `&entry=${p.entry.id}` : ''}`;
  a.setAttribute('aria-label', p.planned ? 'Open the plan' : 'Open the memory');
  a.textContent = '→';
  el.append(body, a);
  return el;
}
