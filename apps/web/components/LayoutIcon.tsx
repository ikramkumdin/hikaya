import type { EntryLayout } from '@tj/core';

/** Tiny page diagrams for the layout picker. */
export function LayoutIcon({ layout }: { layout: EntryLayout }) {
  const photo = '#9fb8a8';
  const line = '#c9c1b4';
  const lines = (x: number, y: number, w: number, n: number) =>
    Array.from({ length: n }, (_, i) => <rect key={i} x={x} y={y + i * 4} width={i === n - 1 ? w * 0.6 : w} height={1.6} fill={line} />);
  return (
    <svg width="34" height="44" viewBox="0 0 34 44" aria-hidden>
      <rect x="0.5" y="0.5" width="33" height="43" rx="2" fill="#fff" stroke="#ddd" />
      {layout === 'hero' && (<><rect x="4" y="4" width="26" height="17" fill={photo} />{lines(4, 25, 26, 4)}</>)}
      {layout === 'full-bleed' && (<><rect x="0.5" y="0.5" width="33" height="43" rx="2" fill={photo} /><rect x="4" y="34" width="18" height="3" fill="#fff" /></>)}
      {layout === 'side-by-side' && (<><rect x="4" y="4" width="20" height="2.5" fill="#999" /><rect x="4" y="10" width="12" height="16" fill={photo} />{lines(18, 10, 12, 5)}</>)}
      {layout === 'grid' && (<>{lines(4, 4, 26, 3)}<rect x="4" y="17" width="12.5" height="10" fill={photo} /><rect x="17.5" y="17" width="12.5" height="10" fill={photo} /><rect x="4" y="29" width="12.5" height="10" fill={photo} /><rect x="17.5" y="29" width="12.5" height="10" fill={photo} /></>)}
      {layout === 'gallery' && (<><rect x="2" y="2" width="30" height="40" fill={photo} /><rect x="2" y="30" width="30" height="12" fill="#00000033" /><rect x="5" y="35" width="14" height="2" fill="#fff" /></>)}
      {layout === 'custom' && (<><rect x="5" y="5" width="14" height="11" fill={photo} transform="rotate(-6 12 10)" /><rect x="15" y="19" width="14" height="10" fill={photo} transform="rotate(5 22 24)" />{lines(5, 33, 18, 2)}<rect x="22" y="5" width="8" height="2" fill="#999" /></>)}
      {layout === 'text-first' && (<>{lines(4, 4, 26, 6)}<rect x="4" y="28" width="26" height="12" fill={photo} /></>)}
    </svg>
  );
}
