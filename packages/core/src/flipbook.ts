/**
 * Book Preview Mode: the journal as a physical book with covers, two-page spreads and
 * animated page turns. Plain HTML/CSS/JS so it runs the same in a browser iframe and in
 * a React Native WebView. Phones held upright get one page at a time (still with page turns).
 */
import type { BookTemplate, Journal } from './types';
import { normalizeTemplate } from './templates';
import { paginate } from './layout';
import { renderParts, esc, APP_NAME } from './render';

export interface FlipbookOptions {
  photoSrc: Record<string, string>;
  webFonts?: boolean;
  /** page number (1-based) to open at */
  startPage?: number;
}

const PX_PER_MM = 96 / 25.4;
/** how far the hardcover boards stand out beyond the pages, in px */
const BO = 7;
/** a faint, tileable paper grain (SVG noise) */
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .55 0 0 0 0 .5 0 0 0 0 .42 0 0 0 .09 0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E")`;

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  return isNaN(r) ? 0 : 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function renderFlipbookHtml(journal: Journal, template: BookTemplate, opts: FlipbookOptions): string {
  const t = normalizeTemplate(template);
  const book = paginate(journal, t);
  const { head, pages, metrics: m, template: tpl } = renderParts(journal, t, book, opts);
  // cloth for the hardcover boards: the cover colour if it is dark enough, else the accent
  const board = luminance(tpl.colors.cover) < 0.55 ? tpl.colors.cover : tpl.colors.accent;
  const W = Math.round(m.pageW * PX_PER_MM);
  const H = Math.round(m.pageH * PX_PER_MM);
  // pages.length is always even (cover … back cover), so every leaf has a front and a back
  const leaves: string[] = [];
  for (let i = 0; i < pages.length; i += 2) {
    leaves.push(`<div class="leaf"><div class="face front">${pages[i]}</div><div class="face back">${pages[i + 1] ?? ''}</div></div>`);
  }
  const start = Math.max(0, Math.min(leaves.length, Math.floor((opts.startPage ?? 1) / 2)));

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>${esc(journal.title || APP_NAME)}</title>
${head}
<style>
html, body { height: 100%; }
body.flip { margin: 0; overflow: hidden; background: ${GRAIN} , radial-gradient(ellipse at 50% 38%, #EAE2D4 0%, #D3C6B0 58%, #B9A88E 100%); background-size: 180px 180px, auto; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; -webkit-user-select: none; user-select: none; touch-action: pan-y; }
#stage { position: fixed; left: 0; right: 0; top: 38px; bottom: 64px; display: flex; align-items: center; justify-content: center; perspective: 2800px; }
#book { position: relative; flex: none; width: ${W * 2}px; height: ${H}px; transition: transform .8s cubic-bezier(.4,.1,.2,1); cursor: pointer; }
#book::before { content: ''; position: absolute; left: var(--sl, 0px); right: var(--sr, 0px); top: 2%; bottom: -2.5%; background: rgba(40,26,12,.42); filter: blur(22px); transition: left .8s, right .8s; z-index: -1; }
/* hardcover boards: a little larger than the pages, showing around open spreads */
.board { position: absolute; top: -${BO}px; bottom: -${BO}px; width: ${W + BO}px; background: linear-gradient(to bottom, rgba(255,255,255,.08), rgba(0,0,0,.12)), ${board}; border-radius: 3px; box-shadow: 0 1px 1px rgba(0,0,0,.35), inset 0 0 0 1px rgba(0,0,0,.18); opacity: 0; transition: opacity .5s; z-index: 0; }
.board.bl { left: -${BO}px; border-radius: 3px 0 0 3px; }
.board.br { left: ${W}px; border-radius: 0 3px 3px 0; }
#book.show-l .board.bl, #book.show-r .board.br { opacity: 1; }
/* page block: stacked paper edges that grow on the side you have read */
.edge { position: absolute; top: 2px; bottom: 2px; width: 0; background: repeating-linear-gradient(to right, #F7F2E8 0 1px, #DCD2C1 1px 2px); box-shadow: 0 0 1px rgba(0,0,0,.25); transition: width .8s cubic-bezier(.4,.1,.2,1); z-index: 0; }
.edge.el { right: ${W * 2}px; border-radius: 2px 0 0 2px; }
.edge.er { left: ${W * 2}px; border-radius: 0 2px 2px 0; }
.crease { position: absolute; top: 0; bottom: 0; left: ${W - 3}px; width: 6px; background: linear-gradient(to right, rgba(0,0,0,0), rgba(0,0,0,.22) 50%, rgba(0,0,0,0)); z-index: ${leaves.length + 5}; pointer-events: none; opacity: 0; transition: opacity .3s; }
#book.open:not(.turning) .crease { opacity: 1; }
.leaf { position: absolute; top: 0; left: ${W}px; width: ${W}px; height: ${H}px; transform-origin: left center; transform-style: preserve-3d; transition: transform 1s cubic-bezier(.645,.045,.355,1); }
.leaf.flipped { transform: rotateY(-180deg); }
/* only the spread in view and its neighbours are built; the rest cost nothing until you turn to them */
.leaf.far { display: none; }
.face { position: absolute; inset: 0; overflow: hidden; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.face.back { transform: rotateY(180deg); }
.face .page { margin: 0 !important; box-shadow: none !important; }
.face::before, .face::after { content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 5; }
/* paper grain on inner pages */
/* (no blend mode: blending every page made phones run out of memory) */
.face::before { background-image: ${GRAIN}; background-size: 180px 180px; opacity: .4; }
/* pages curve down into the spine and catch a little light at the fore-edge */
.face.front::after { background: linear-gradient(to right, rgba(0,0,0,.34) 0%, rgba(0,0,0,.16) 1.6%, rgba(0,0,0,.06) 4.5%, rgba(0,0,0,0) 10%, rgba(255,255,255,0) 90%, rgba(255,255,255,.05) 97%, rgba(0,0,0,.06) 100%); }
.face.back::after { background: linear-gradient(to left, rgba(0,0,0,.34) 0%, rgba(0,0,0,.16) 1.6%, rgba(0,0,0,.06) 4.5%, rgba(0,0,0,0) 10%, rgba(255,255,255,0) 90%, rgba(255,255,255,.05) 97%, rgba(0,0,0,.06) 100%); }
/* the covers are boards: a cloth sheen and a hinge groove instead of a paper fold */
.leaf:first-child .face.front::before, .leaf:last-child .face.back::before { opacity: .25; }
.leaf:first-child .face.front::after { background: linear-gradient(to right, rgba(0,0,0,.30) 0, rgba(0,0,0,.30) 1.2%, rgba(255,255,255,.14) 1.6%, rgba(0,0,0,.10) 2.6%, rgba(0,0,0,0) 4%, rgba(255,255,255,.07) 60%, rgba(0,0,0,.10) 100%); }
.leaf:last-child .face.back::after { background: linear-gradient(to left, rgba(0,0,0,.30) 0, rgba(0,0,0,.30) 1.2%, rgba(255,255,255,.14) 1.6%, rgba(0,0,0,.10) 2.6%, rgba(0,0,0,0) 4%, rgba(255,255,255,.07) 60%, rgba(0,0,0,.10) 100%); }
.leaf.turning .face::after { animation: shade 1s ease; }
@keyframes shade { 50% { background-color: rgba(0,0,0,.16); } }
.leaf.turning { filter: drop-shadow(0 6px 10px rgba(30,20,10,.25)); }
#bar { position: fixed; left: 0; right: 0; bottom: 0; height: 64px; display: flex; align-items: center; justify-content: center; gap: 14px; color: #4A4238; font-size: 13px; letter-spacing: .04em; }
#bar button { width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(74,66,56,.25); background: rgba(255,255,255,.6); color: #2A241E; font-size: 18px; cursor: pointer; }
#bar button:disabled { opacity: .3; cursor: default; }
#label { min-width: 120px; text-align: center; font-variant-numeric: tabular-nums; }
#range { width: min(40vw, 260px); accent-color: #2F4A3A; }
.hint { position: fixed; top: 10px; left: 0; right: 0; text-align: center; color: rgba(60,52,44,.55); font-size: 12px; letter-spacing: .08em; transition: opacity 1s; }
</style>
</head><body class="flip">
<div id="stage"><div id="book"><div class="board bl"></div><div class="board br"></div><div class="edge el"></div><div class="edge er"></div>${leaves.join('')}<div class="crease"></div></div></div>
<div class="hint" id="hint">Tap the right page to turn · swipe or use ← →</div>
<div id="bar"><button id="prev" aria-label="Previous page">‹</button><input id="range" type="range" min="0" max="${leaves.length}" value="${start}" aria-label="Spread"><span id="label"></span><button id="next" aria-label="Next page">›</button></div>
<script>
(function () {
  var W = ${W}, H = ${H}, N = ${pages.length};
  var leaves = Array.prototype.slice.call(document.querySelectorAll('.leaf'));
  var L = leaves.length, flipped = ${start}, side = ${start > 0 ? "'left'" : "'right'"};
  var book = document.getElementById('book'), stage = document.getElementById('stage');
  var label = document.getElementById('label'), range = document.getElementById('range');
  function single() { return stage.clientWidth < stage.clientHeight * 0.95; }
  function zorder(moving) {
    leaves.forEach(function (l, i) {
      l.style.zIndex = i === moving ? L + 2 : (i < flipped ? i + 1 : L - i);
      // keep the leaves either side of the open spread (and the one turning); hide the rest
      l.classList.toggle('far', i !== moving && (i < flipped - 2 || i > flipped + 1));
    });
  }
  function apply(moving) {
    leaves.forEach(function (l, i) { l.classList.toggle('flipped', i < flipped); });
    zorder(moving);
    if (moving >= 0 && leaves[moving]) {
      var l = leaves[moving]; l.classList.add('turning'); book.classList.add('turning');
      setTimeout(function () { l.classList.remove('turning'); book.classList.remove('turning'); zorder(-1); }, 1000);
    }
    layout();
    var left = flipped > 0 ? flipped * 2 : 0, right = flipped < L ? flipped * 2 + 1 : 0;
    var name = function (n) { return n === 1 ? 'Cover' : n === N ? 'Back cover' : 'Page ' + n; };
    if (single()) label.textContent = name(side === 'left' ? left : right) + ' / ' + N;
    else label.textContent = left && right ? 'Pages ' + left + '–' + right + ' / ' + N : name(left || right) + ' / ' + N;
    range.value = flipped;
    document.getElementById('prev').disabled = flipped === 0 && (side === 'right' || !single());
    document.getElementById('next').disabled = flipped === L && (side === 'left' || !single());
  }
  function layout() {
    var one = single();
    var aw = stage.clientWidth * 0.94, ah = stage.clientHeight * 0.95;
    var s = Math.min(aw / (one ? W : W * 2), ah / H);
    var tx = 0;
    if (one) tx = side === 'left' ? W / 2 : -W / 2;
    else if (flipped === 0) tx = -W / 2;
    else if (flipped === L) tx = W / 2;
    book.style.transform = 'scale(' + s + ') translateX(' + tx + 'px)';
    // the soft shadow only sits under pages that are showing
    var showL = flipped > 0, showR = flipped < L;
    book.style.setProperty('--sl', showL ? '2%' : W + 'px');
    book.style.setProperty('--sr', showR ? '2%' : W + 'px');
    book.classList.toggle('show-l', showL); book.classList.toggle('show-r', showR);
    book.classList.toggle('open', showL && showR && !one);
    // inner pages only: the covers are boards, so the block sits under the pages you can still turn to
    var inner = Math.max(1, L - 1), maxT = Math.max(4, Math.min(12, L * 0.6));
    var leftT = showL ? Math.max(1.5, maxT * Math.min(1, (flipped - 0.5) / inner)) : 0;
    var rightT = showR ? Math.max(1.5, maxT * Math.min(1, (L - flipped - 0.5) / inner)) : 0;
    book.querySelector('.edge.el').style.width = leftT + 'px';
    book.querySelector('.edge.er').style.width = rightT + 'px';
  }
  function next() {
    if (single()) {
      if (side === 'left' && flipped < L) { side = 'right'; return apply(-1); }
      if (side === 'right' && flipped < L) { flipped++; side = 'left'; return apply(flipped - 1); }
      return;
    }
    if (flipped < L) { flipped++; side = 'left'; apply(flipped - 1); }
  }
  function prev() {
    if (single()) {
      if (side === 'right' && flipped > 0) { side = 'left'; return apply(-1); }
      if (side === 'left' && flipped > 0) { flipped--; side = 'right'; return apply(flipped); }
      return;
    }
    if (flipped > 0) { flipped--; side = 'right'; apply(flipped); }
  }
  function hideHint() { var h = document.getElementById('hint'); if (h) h.style.opacity = 0; }
  book.addEventListener('click', function (e) {
    hideHint();
    var r = book.getBoundingClientRect();
    var mid = single() ? r.left + r.width / 2 + (side === 'left' ? -r.width / 4 : r.width / 4) : r.left + r.width / 2;
    if (e.clientX >= mid) next(); else prev();
  });
  document.getElementById('next').onclick = function () { hideHint(); next(); };
  document.getElementById('prev').onclick = function () { hideHint(); prev(); };
  range.oninput = function () { var v = +range.value; if (v === flipped) return; var moving = v > flipped ? v - 1 : v; flipped = v; side = v > 0 ? 'left' : 'right'; apply(moving); };
  document.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); });
  var x0 = null;
  document.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) { hideHint(); dx < 0 ? next() : prev(); }
  });
  window.addEventListener('resize', function () { layout(); apply(-1); });
  setTimeout(hideHint, 4000);
  apply(-1);
})();
</script>
</body></html>`;
}
