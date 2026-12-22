'use client';
import {
  FONTS, LAYOUTS, PAGE_SIZES, PALETTES, PERSONALITIES,
  type BookTemplate, type EntryLayout, type FontId, type PageSizeId,
} from '@tj/core';

function Chips<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="chips">
      {options.map(([v, label]) => (
        <button type="button" key={String(v)} className={`chip ${v === value ? 'on' : ''}`} onClick={() => onChange(v)}>{label}</button>
      ))}
    </div>
  );
}

/** Every customizable property of a book template, grouped into calm sections. */
export function TemplateControls({ t, onChange }: { t: BookTemplate; onChange: (t: BookTemplate) => void }) {
  const set = <K extends keyof BookTemplate>(k: K, v: BookTemplate[K]) => onChange({ ...t, [k]: v });
  const fontOptions = (Object.keys(FONTS) as FontId[]).map((f) => <option key={f} value={f}>{FONTS[f].label}</option>);

  return (
    <div className="design">
      <details open>
        <summary>Typography</summary>
        <div className="grid2">
          <div>
            <span className="label">Headings</span>
            <select className="select" value={t.fonts.heading} onChange={(e) => set('fonts', { ...t.fonts, heading: e.target.value as FontId })}>{fontOptions}</select>
          </div>
          <div>
            <span className="label">Body</span>
            <select className="select" value={t.fonts.body} onChange={(e) => set('fonts', { ...t.fonts, body: e.target.value as FontId })}>{fontOptions}</select>
          </div>
        </div>
        <span className="label">Heading weight</span>
        <Chips value={t.weights.heading} onChange={(v) => set('weights', { ...t.weights, heading: v })} options={[[300, 'Thin'], [400, 'Regular'], [600, 'Semibold'], [700, 'Bold']]} />
        <span className="label">Body weight</span>
        <Chips value={t.weights.body} onChange={(v) => set('weights', { ...t.weights, body: v })} options={[[300, 'Light'], [400, 'Regular']]} />
        <span className="label">Text size · {Math.round(t.fontScale * 100)}%</span>
        <input type="range" min={0.85} max={1.2} step={0.05} value={t.fontScale} onChange={(e) => set('fontScale', Number(e.target.value))} />
        <span className="label">Headings</span>
        <div className="row">
          <Chips value={t.headingCase} onChange={(v) => set('headingCase', v)} options={[['normal', 'Aa'], ['upper', 'AA']]} />
          <Chips value={t.align} onChange={(v) => set('align', v)} options={[['left', 'Left'], ['center', 'Centred']]} />
        </div>
        <label className="check"><input type="checkbox" checked={t.chapterNumbers} onChange={(e) => set('chapterNumbers', e.target.checked)} /> Chapter numbers (N° 01)</label>
      </details>

      <details open>
        <summary>Colour</summary>
        <span className="label">Palettes</span>
        <div className="palette">
          {PALETTES.map((p) => (
            <button type="button" key={p.name} title={p.name} onClick={() => set('colors', { ...p.colors })}>
              {[p.colors.cover, p.colors.page, p.colors.accent, p.colors.text].map((c, i) => <span key={i} style={{ background: c }} />)}
            </button>
          ))}
        </div>
        <span className="label">Fine-tune</span>
        <div className="colors">
          {([['page', 'Page'], ['text', 'Text'], ['muted', 'Soft text'], ['accent', 'Accent'], ['cover', 'Cover'], ['coverText', 'Cover text']] as const).map(([k, label]) => (
            <label key={k} className="color-field">
              <input type="color" value={t.colors[k]} onChange={(e) => set('colors', { ...t.colors, [k]: e.target.value })} />
              {label}
            </label>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={t.texture} onChange={(e) => set('texture', e.target.checked)} /> Paper texture</label>
      </details>

      <details open>
        <summary>Cover &amp; photos</summary>
        <span className="label">Cover</span>
        <Chips value={t.coverStyle} onChange={(v) => set('coverStyle', v)} options={[['masthead', 'Magazine'], ['gallery', 'Gallery'], ['full-photo', 'Full photo'], ['framed', 'Framed'], ['split', 'Split'], ['typographic', 'Text only']]} />
        <span className="label">Photo frames</span>
        <Chips value={t.photoStyle} onChange={(v) => set('photoStyle', v)} options={[['clean', 'Clean'], ['rounded', 'Rounded'], ['polaroid', 'Polaroid'], ['tape', 'Washi tape']]} />
        <span className="label">Photo arrangement</span>
        <Chips value={t.gridStyle} onChange={(v) => set('gridStyle', v)} options={[['even', 'Even grid'], ['asymmetric', 'Asymmetric'], ['scattered', 'Scattered']]} />
        <span className="label">Motifs</span>
        <Chips value={t.personality} onChange={(v) => set('personality', v)} options={Object.entries(PERSONALITIES) as [BookTemplate['personality'], string][]} />
        <p className="small muted" style={{ margin: '6px 0 0', lineHeight: 1.5 }}>Expedition adds contour maps, scrapbook adds stamps and postcards, editorial adds drop caps.</p>
      </details>

      <details>
        <summary>Pages</summary>
        <span className="label">Page size</span>
        <select className="select" value={t.pageSize} onChange={(e) => set('pageSize', e.target.value as PageSizeId)}>
          {(Object.keys(PAGE_SIZES) as PageSizeId[]).map((p) => <option key={p} value={p}>{PAGE_SIZES[p].label}</option>)}
        </select>
        <span className="label">Margins</span>
        <Chips value={t.margin} onChange={(v) => set('margin', v)} options={[['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Generous']]} />
        <span className="label">Divider</span>
        <Chips value={t.divider} onChange={(v) => set('divider', v)} options={[['none', 'None'], ['hairline', 'Hairline'], ['line', 'Bar'], ['route', 'Route'], ['ornament', '❦'], ['dots', '• • •']]} />
        <span className="label">Default layout for new entries</span>
        <select className="select" value={t.defaultLayout} onChange={(e) => set('defaultLayout', e.target.value as EntryLayout)}>
          {(Object.keys(LAYOUTS) as EntryLayout[]).map((l) => <option key={l} value={l}>{LAYOUTS[l].label}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={t.showContents} onChange={(e) => set('showContents', e.target.checked)} /> Contents page</label>
        <label className="check"><input type="checkbox" checked={t.showPageNumbers} onChange={(e) => set('showPageNumbers', e.target.checked)} /> Page numbers</label>
      </details>
    </div>
  );
}

export function TemplatePicker({ templates, value, onPick }: { templates: BookTemplate[]; value: string; onPick: (id: string) => void }) {
  return (
    <div className="tpl-chips">
      {templates.map((t) => (
        <button type="button" key={t.id} className={`tpl-chip ${t.id === value ? 'on' : ''}`} onClick={() => onPick(t.id)}>
          {t.name}
          <div className="swatches">{[t.colors.cover, t.colors.page, t.colors.accent, t.colors.text].map((c, i) => <span key={i} style={{ background: c }} />)}</div>
        </button>
      ))}
    </div>
  );
}
