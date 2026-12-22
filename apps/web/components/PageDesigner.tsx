'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import {
  BIND_LABELS, blankPage, customPages, freeFonts, freePhoto, freePhotoCss, freeText, freeTextCss, googleFontsHref, metrics, normalizeTemplate, roleSize, uid,
  type BookTemplate, type FreeItem, type FreePage, type JournalEntry, type PhotoRef,
} from '@tj/core';
import { addPhoto } from '@/lib/db';

const MM = 3.7795; // css px per mm
const SNAP = 0.012;
const MIN = 0.03;

type Corner = 'nw' | 'ne' | 'sw' | 'se';
type Gesture = { kind: 'move' | Corner; id: string; sx: number; sy: number; start: FreeItem; rect: DOMRect };

const camel = (o: Record<string, string>): CSSProperties =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v])) as CSSProperties;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/**
 * Drag-and-drop editor for a memory's Custom pages. Boxes are stored as fractions of the page and
 * drawn with the same styles as the book renderer, so what you place here is what prints.
 */
export function PageDesigner({
  entry, setEntry, template, photoSrc,
}: {
  entry: JournalEntry;
  setEntry: (fn: (e: JournalEntry) => JournalEntry) => void;
  template: BookTemplate;
  photoSrc: Record<string, string>;
}) {
  const t = useMemo(() => normalizeTemplate(template), [template]);
  const m = useMemo(() => metrics(t), [t]);
  const fonts = useMemo(() => freeFonts(t), [t]);
  const pages = useMemo(() => customPages(entry, m), [entry, m]);
  const [pi, setPi] = useState(0);
  const pageIdx = Math.min(pi, pages.length - 1);
  const page = pages[pageIdx];
  const [sel, setSel] = useState<string | null>(null);
  const [live, setLive] = useState<FreeItem | null>(null); // the box being dragged, before it is saved
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const [scale, setScale] = useState(0.5);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localSrc, setLocalSrc] = useState<Record<string, string>>({});
  const gesture = useRef<Gesture | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const past = useRef<FreePage[][]>([]);
  const future = useRef<FreePage[][]>([]);
  const [, bump] = useState(0);

  // fonts of the book design, so the boxes look like the printed page
  useEffect(() => {
    const href = googleFontsHref(t);
    if (!href || document.querySelector(`link[href="${href}"]`)) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    document.head.appendChild(l);
  }, [t]);

  // fit the page into the pane
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth - 24;
      const h = Math.max(320, el.clientHeight - 24);
      setScale(Math.max(0.2, Math.min(w / (m.pageW * MM), h / (m.pageH * MM))));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [m.pageW, m.pageH]);

  /** Save new pages, remembering the old ones for Undo. */
  const commit = useCallback(
    (next: FreePage[]) => {
      past.current = [...past.current.slice(-49), pages];
      future.current = [];
      setEntry((e) => ({ ...e, pages: next }));
      bump((n) => n + 1);
    },
    [pages, setEntry],
  );
  const editPage = (fn: (items: FreeItem[]) => FreeItem[]) => commit(pages.map((p, i) => (i === pageIdx ? { ...p, items: fn(p.items) } : p)));
  const editItem = (id: string, patch: Partial<FreeItem>) => editPage((items) => items.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  function undo() {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(pages);
    setEntry((e) => ({ ...e, pages: prev }));
    bump((n) => n + 1);
  }
  function redo() {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(pages);
    setEntry((e) => ({ ...e, pages: next }));
    bump((n) => n + 1);
  }

  const items = page.items.map((it) => (live && it.id === live.id ? live : it));
  const selected = items.find((it) => it.id === sel) ?? null;
  const src = (p?: PhotoRef) => (p ? photoSrc[p.id] || localSrc[p.id] : undefined);

  // ---------------------------------------------------------------- dragging & resizing

  function snapLines(skip: string) {
    const mx = m.margin / m.pageW;
    const my = m.margin / m.pageH;
    const x = [0, mx, 0.5, 1 - mx, 1];
    const y = [0, my, 0.5, 1 - my, 1];
    for (const it of page.items) {
      if (it.id === skip) continue;
      x.push(it.x, it.x + it.w / 2, it.x + it.w);
      y.push(it.y, it.y + it.h / 2, it.y + it.h);
    }
    return { x, y };
  }
  /** Nudge any of `edges` that is close to a guide line onto it; returns the shift and the lines hit. */
  function snap(edges: number[], lines: number[]) {
    let best: { d: number; line: number } | null = null;
    for (const e of edges) for (const l of lines) {
      const d = l - e;
      if (Math.abs(d) < SNAP && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, line: l };
    }
    return best ? { shift: best.d, hit: [best.line] } : { shift: 0, hit: [] as number[] };
  }

  function down(ev: RPointerEvent, it: FreeItem, kind: Gesture['kind']) {
    ev.stopPropagation();
    if (ev.button !== 0) return;
    setSel(it.id);
    setPicker(false);
    const rect = pageRef.current!.getBoundingClientRect();
    gesture.current = { kind, id: it.id, sx: ev.clientX, sy: ev.clientY, start: it, rect };
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
  }

  function move(ev: RPointerEvent) {
    const g = gesture.current;
    if (!g) return;
    const dx = (ev.clientX - g.sx) / g.rect.width;
    const dy = (ev.clientY - g.sy) / g.rect.height;
    if (!live && Math.abs(dx) + Math.abs(dy) < 0.002) return;
    const s = g.start;
    const lines = snapLines(g.id);
    let n: FreeItem;
    if (g.kind === 'move') {
      n = { ...s, x: s.x + dx, y: s.y + dy };
      const sx = snap([n.x, n.x + n.w / 2, n.x + n.w], lines.x);
      const sy = snap([n.y, n.y + n.h / 2, n.y + n.h], lines.y);
      n.x = clamp(n.x + sx.shift, -n.w + 0.05, 0.95);
      n.y = clamp(n.y + sy.shift, -n.h + 0.05, 0.95);
      setGuides({ x: sx.hit, y: sy.hit });
    } else {
      let l = s.x, r = s.x + s.w, tp = s.y, b = s.y + s.h;
      if (g.kind.includes('w')) l = Math.min(r - MIN, l + dx);
      if (g.kind.includes('e')) r = Math.max(l + MIN, r + dx);
      if (g.kind.includes('n')) tp = Math.min(b - MIN, tp + dy);
      if (g.kind.includes('s')) b = Math.max(tp + MIN, b + dy);
      const sx = snap([g.kind.includes('w') ? l : r], lines.x);
      const sy = snap([g.kind.includes('n') ? tp : b], lines.y);
      if (g.kind.includes('w')) l += sx.shift; else r += sx.shift;
      if (g.kind.includes('n')) tp += sy.shift; else b += sy.shift;
      n = { ...s, x: l, y: tp, w: r - l, h: b - tp };
      setGuides({ x: sx.hit, y: sy.hit });
    }
    setLive(n);
  }

  function up() {
    const g = gesture.current;
    gesture.current = null;
    setGuides({ x: [], y: [] });
    if (g && live) editItem(g.id, { x: live.x, y: live.y, w: live.w, h: live.h });
    setLive(null);
  }

  // keyboard: delete, nudge, undo
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if (typing || !selected) return;
      const step = e.shiftKey ? 0.02 : 0.004;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (d) {
        e.preventDefault();
        editItem(selected.id, { x: selected.x + d[0], y: selected.y + d[1] });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeSelected();
      } else if (e.key === 'Escape') setSel(null);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  // mark text boxes whose words do not fit
  useLayoutEffect(() => {
    pageRef.current?.querySelectorAll<HTMLElement>('.pd-words').forEach((el) => {
      el.parentElement!.toggleAttribute('data-over', el.scrollHeight > el.clientHeight + 2);
    });
  });

  // ---------------------------------------------------------------- actions

  function addText() {
    const it: FreeItem = { id: uid('fi_'), kind: 'text', text: 'Your words', role: 'body', x: 0.2, y: 0.42, w: 0.6, h: 0.12 };
    editPage((xs) => [...xs, it]);
    setSel(it.id);
    setTimeout(() => textRef.current?.select(), 50);
  }
  function addPhotoBox(p?: PhotoRef) {
    const ratio = p ? p.width / p.height || 1.5 : 1.5;
    const w = 0.56;
    const h = Math.min(0.6, (w * m.pageW) / ratio / m.pageH);
    const it: FreeItem = { id: uid('fi_'), kind: 'photo', photoId: p?.id, x: (1 - w) / 2, y: (1 - h) / 2, w, h };
    editPage((xs) => [...xs, it]);
    setSel(it.id);
    setPicker(false);
  }
  async function upload(files: FileList | null, into?: string) {
    if (!files?.length) return;
    setBusy(true);
    try {
      const added: PhotoRef[] = [];
      for (const f of Array.from(files)) {
        if (!f.type.startsWith('image/')) continue;
        const p = await addPhoto(f);
        added.push(p);
        setLocalSrc((s) => ({ ...s, [p.id]: URL.createObjectURL(f) }));
      }
      if (!added.length) return;
      const boxes: FreeItem[] = into ? [] : added.map((p, i) => {
        const w = 0.5;
        const h = Math.min(0.55, (w * m.pageW) / (p.width / p.height || 1.5) / m.pageH);
        return { id: uid('fi_'), kind: 'photo', photoId: p.id, x: 0.25 + i * 0.03, y: 0.22 + i * 0.03, w, h };
      });
      past.current = [...past.current.slice(-49), pages];
      future.current = [];
      setEntry((e) => ({
        ...e,
        photos: [...e.photos, ...added],
        pages: customPages(e, m).map((pg, i) =>
          i !== pageIdx ? pg : { ...pg, items: into ? pg.items.map((it) => (it.id === into ? { ...it, photoId: added[0].id } : it)) : [...pg.items, ...boxes] }),
      }));
      if (boxes.length) setSel(boxes[boxes.length - 1].id);
      setPicker(false);
    } catch (err) {
      alert(`Could not add that photo: ${(err as Error).message}. HEIC photos may need to be exported as JPG first.`);
    } finally {
      setBusy(false);
    }
  }
  function removeSelected() {
    if (!sel) return;
    editPage((xs) => xs.filter((x) => x.id !== sel));
    setSel(null);
  }
  function duplicate() {
    if (!selected) return;
    const c = { ...selected, id: uid('fi_'), x: selected.x + 0.03, y: selected.y + 0.03 };
    editPage((xs) => [...xs, c]);
    setSel(c.id);
  }
  function layer(dir: 'front' | 'back') {
    if (!selected) return;
    editPage((xs) => {
      const rest = xs.filter((x) => x.id !== selected.id);
      return dir === 'front' ? [...rest, selected] : [selected, ...rest];
    });
  }
  function addPage() {
    const next = [...pages.slice(0, pageIdx + 1), blankPage(), ...pages.slice(pageIdx + 1)];
    commit(next);
    setPi(pageIdx + 1);
    setSel(null);
  }
  function duplicatePage() {
    const copy: FreePage = { id: uid('fp_'), items: page.items.map((it) => ({ ...it, id: uid('fi_') })) };
    commit([...pages.slice(0, pageIdx + 1), copy, ...pages.slice(pageIdx + 1)]);
    setPi(pageIdx + 1);
  }
  function deletePage() {
    if (pages.length === 1) {
      if (page.items.length && !confirm('Clear everything on this page?')) return;
      commit([blankPage()]);
    } else {
      if (page.items.length && !confirm(`Delete page ${pageIdx + 1} of this memory?`)) return;
      commit(pages.filter((_, i) => i !== pageIdx));
      setPi(Math.max(0, pageIdx - 1));
    }
    setSel(null);
  }

  // ---------------------------------------------------------------- drawing

  const frame = camel(freePhotoCss(t));
  const box = (it: FreeItem): CSSProperties => ({ left: `${it.x * 100}%`, top: `${it.y * 100}%`, width: `${it.w * 100}%`, height: `${it.h * 100}%` });

  return (
    <div className="pd">
      <div className="pd-bar">
        <div className="pd-group">
          <button className="icon-btn" disabled={pageIdx === 0} onClick={() => { setPi(pageIdx - 1); setSel(null); }} aria-label="Previous page">‹</button>
          <span className="pd-count">Page {pageIdx + 1} of {pages.length}</span>
          <button className="icon-btn" disabled={pageIdx === pages.length - 1} onClick={() => { setPi(pageIdx + 1); setSel(null); }} aria-label="Next page">›</button>
        </div>
        <div className="pd-group">
          <button className="btn small" onClick={addText}>＋ Text</button>
          <span className="pd-pop">
            <button className="btn small" onClick={() => (entry.photos.length ? setPicker((v) => !v) : fileRef.current?.click())}>{busy ? 'Adding…' : '＋ Photo'}</button>
            {picker && (
              <div className="pd-picker">
                <div className="tiny">This memory&apos;s photos</div>
                <div className="pd-thumbs">
                  {entry.photos.map((p) => (
                    <button key={p.id} onClick={() => addPhotoBox(p)} aria-label={p.caption || 'Photo'}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {src(p) ? <img src={src(p)} alt="" /> : <span />}
                    </button>
                  ))}
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn small" onClick={() => fileRef.current?.click()}>Upload new</button>
                  <button className="btn small ghost" onClick={() => addPhotoBox()}>Empty frame</button>
                </div>
              </div>
            )}
          </span>
          <button className="btn small ghost" onClick={addPage}>＋ Page</button>
          <button className="btn small ghost" onClick={duplicatePage} title="Copy this page">Copy page</button>
          <button className="btn small ghost" onClick={deletePage}>{pages.length === 1 ? 'Clear page' : 'Delete page'}</button>
        </div>
        <div className="pd-group">
          <button className="icon-btn" onClick={undo} disabled={!past.current.length} title="Undo" aria-label="Undo">↶</button>
          <button className="icon-btn" onClick={redo} disabled={!future.current.length} title="Redo" aria-label="Redo">↷</button>
        </div>
      </div>

      {selected && (
        <div className="pd-bar pd-props">
          {selected.kind === 'text' ? (
            <TextProps it={selected} entry={entry} m={m} colors={t.colors} textRef={textRef} onChange={(p) => editItem(selected.id, p)} />
          ) : (
            <div className="pd-group">
              <span className="tiny">Photo</span>
              <div className="pd-thumbs small">
                {entry.photos.map((p) => (
                  <button key={p.id} className={selected.photoId === p.id ? 'on' : ''} onClick={() => editItem(selected.id, { photoId: p.id })} aria-label={p.caption || 'Use this photo'}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {src(p) ? <img src={src(p)} alt="" /> : <span />}
                  </button>
                ))}
                <button onClick={() => { fileRef.current!.dataset.into = selected.id; fileRef.current!.click(); }} aria-label="Upload a photo into this frame">＋</button>
              </div>
              <div className="seg">
                <button className={(selected.fit ?? 'cover') === 'cover' ? 'on' : ''} onClick={() => editItem(selected.id, { fit: 'cover' })}>Fill</button>
                <button className={selected.fit === 'contain' ? 'on' : ''} onClick={() => editItem(selected.id, { fit: 'contain' })}>Whole photo</button>
              </div>
            </div>
          )}
          <div className="pd-group">
            <button className="btn small ghost" onClick={() => layer('front')}>To front</button>
            <button className="btn small ghost" onClick={() => layer('back')}>To back</button>
            <button className="btn small ghost" onClick={duplicate}>Duplicate</button>
            <button className="btn small ghost danger" onClick={removeSelected}>Delete</button>
          </div>
        </div>
      )}

      <div className="pd-stage" ref={stageRef} onPointerDown={() => { setSel(null); setPicker(false); }}>
        <div style={{ width: m.pageW * MM * scale, height: m.pageH * MM * scale, flex: 'none' }}>
          <div
            ref={pageRef}
            className="pd-page"
            style={{ width: `${m.pageW}mm`, height: `${m.pageH}mm`, transform: `scale(${scale})`, background: t.colors.page }}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <div className="pd-margin" style={{ inset: `${m.margin}mm` }} />
            {items.map((it) => {
              const p = it.kind === 'photo' ? freePhoto(it, entry) : undefined;
              const s = src(p);
              return (
                <div
                  key={it.id}
                  className={`pd-item ${it.kind} ${sel === it.id ? 'sel' : ''}`}
                  style={{ ...box(it), ...(it.kind === 'photo' ? frame : {}) }}
                  onPointerDown={(e) => down(e, it, 'move')}
                  onDoubleClick={() => it.kind === 'text' && textRef.current?.focus()}
                >
                  {it.kind === 'photo' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    s ? <img src={s} alt="" draggable={false} style={{ objectFit: it.fit ?? 'cover' }} /> : <div className="pd-empty"><span>Add a photo<small>won&apos;t print</small></span></div>
                  ) : (
                    <div className="pd-words" style={camel(freeTextCss(it, t, m, fonts))}>{freeText(it, entry) || (it.bind ? `(${BIND_LABELS[it.bind]} is empty)` : '')}</div>
                  )}
                  {sel === it.id &&
                    (['nw', 'ne', 'sw', 'se'] as Corner[]).map((c) => (
                      <span key={c} className={`pd-h ${c}`} style={{ transform: `scale(${1 / scale})` }} onPointerDown={(e) => down(e, it, c)} />
                    ))}
                </div>
              );
            })}
            {guides.x.map((x) => <div key={`x${x}`} className="pd-guide v" style={{ left: `${x * 100}%` }} />)}
            {guides.y.map((y) => <div key={`y${y}`} className="pd-guide h" style={{ top: `${y * 100}%` }} />)}
            {!items.length && <div className="pd-hint" style={{ fontSize: `${14 / scale}px` }}>Add text or photos with the buttons above, then drag them anywhere.</div>}
          </div>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const into = e.target.dataset.into;
          delete e.target.dataset.into;
          upload(e.target.files, into);
          e.target.value = '';
        }}
      />
      <p className="tiny pd-tip">Drag to move · corners to resize · boxes snap to the margins, the middle and each other · double-click text to edit</p>
    </div>
  );
}

function TextProps({ it, entry, m, colors, textRef, onChange }: {
  it: FreeItem;
  colors: BookTemplate['colors'];
  entry: JournalEntry;
  m: ReturnType<typeof metrics>;
  textRef: React.RefObject<HTMLTextAreaElement | null>;
  onChange: (p: Partial<FreeItem>) => void;
}) {
  const size = it.size ?? roleSize(it.role ?? 'body', m);
  return (
    <>
      <div className="pd-group pd-text-edit">
        <select className="input small" value={it.bind ?? 'own'} aria-label="What this box shows"
          onChange={(e) => {
            const v = e.target.value;
            onChange(v === 'own' ? { bind: undefined, text: freeText(it, entry) } : { bind: v as FreeItem['bind'] });
          }}>
          <option value="own">My own words</option>
          {Object.entries(BIND_LABELS).map(([k, v]) => <option key={k} value={k}>{v} (from Write)</option>)}
        </select>
        {it.bind ? (
          <span className="tiny">Shows the memory&apos;s {BIND_LABELS[it.bind].toLowerCase()}. Change it in Write, or pick &quot;My own words&quot;.</span>
        ) : (
          <textarea ref={textRef} className="textarea" rows={2} value={it.text ?? ''} aria-label="Text" onChange={(e) => onChange({ text: e.target.value })} />
        )}
      </div>
      <div className="pd-group">
        <div className="seg">
          {(['heading', 'body', 'label'] as const).map((r) => (
            <button key={r} className={(it.role ?? 'body') === r ? 'on' : ''} onClick={() => onChange({ role: r, size: undefined })}>{r === 'heading' ? 'Title' : r === 'body' ? 'Body' : 'Label'}</button>
          ))}
        </div>
        <button className="icon-btn" onClick={() => onChange({ size: Math.max(5, Math.round((size - 1) * 2) / 2) })} aria-label="Smaller">A−</button>
        <span className="pd-count">{size}pt</span>
        <button className="icon-btn" onClick={() => onChange({ size: Math.min(120, Math.round((size + 1) * 2) / 2) })} aria-label="Bigger">A+</button>
        <div className="seg">
          {(['left', 'center', 'right'] as const).map((a) => (
            <button key={a} className={(it.align ?? 'left') === a ? 'on' : ''} onClick={() => onChange({ align: a })} aria-label={`Align ${a}`}>{a === 'left' ? '⇤' : a === 'center' ? '↔' : '⇥'}</button>
          ))}
        </div>
        <button className={`icon-btn ${it.bold ? 'on' : ''}`} onClick={() => onChange({ bold: !it.bold })} aria-label="Bold"><b>B</b></button>
        <button className={`icon-btn ${it.italic ? 'on' : ''}`} onClick={() => onChange({ italic: !it.italic })} aria-label="Italic"><i>I</i></button>
        <div className="pd-colors">
          {(['text', 'accent', 'muted', 'light'] as const).map((c) => (
            <button key={c} style={{ background: c === 'light' ? '#fff' : colors[c] }} className={`sw ${(it.color ?? (it.role === 'label' ? 'muted' : 'text')) === c ? 'on' : ''}`} onClick={() => onChange({ color: c })} aria-label={`Colour: ${c}`} />
          ))}
        </div>
      </div>
    </>
  );
}
