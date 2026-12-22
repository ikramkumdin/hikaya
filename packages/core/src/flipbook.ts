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

export function renderFlipbookHtml(journal: Journal, template: BookTemplate, opts: FlipbookOptions): string {
  const t = normalizeTemplate(template);
  const book = paginate(journal, t);
  const { head, pages, metrics: m } = renderParts(journal, t, book, opts);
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
body.flip { margin: 0; overflow: hidden; background: radial-gradient(ellipse at 50% 40%, #F4EFE6 0%, #E3DACB 70%, #D6CBB8 100%); font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; -webkit-user-select: none; user-select: none; touch-action: pan-y; }
#stage { position: fixed; left: 0; right: 0; top: 0; bottom: 64px; display: flex; align-items: center; justify-content: center; perspective: 2800px; }
#book { position: relative; flex: none; width: ${W * 2}px; height: ${H}px; transition: transform .8s cubic-bezier(.4,.1,.2,1); cursor: pointer; }
#book::before { content: ''; position: absolute; left: var(--sl, 0px); right: var(--sr, 0px); top: 1%; bottom: -1.5%; background: rgba(40,28,16,.28); filter: blur(18px); transition: left .8s, right .8s; z-index: -1; }
.leaf { position: absolute; top: 0; left: ${W}px; width: ${W}px; height: ${H}px; transform-origin: left center; transform-style: preserve-3d; transition: transform 1s cubic-bezier(.645,.045,.355,1); }
.leaf.flipped { transform: rotateY(-180deg); }
.face { position: absolute; inset: 0; overflow: hidden; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.face.back { transform: rotateY(180deg); }
.face .page { margin: 0 !important; box-shadow: none !important; }
.face::after { content: ''; position: absolute; inset: 0; pointer-events: none; }
.face.front::after { background: linear-gradient(to right, rgba(0,0,0,.22) 0%, rgba(0,0,0,.06) 2.5%, rgba(0,0,0,0) 7%, rgba(255,255,255,0) 94%, rgba(255,255,255,.06) 100%); }
.face.back::after { background: linear-gradient(to left, rgba(0,0,0,.22) 0%, rgba(0,0,0,.06) 2.5%, rgba(0,0,0,0) 7%); }
.leaf:first-child .face.front::after, .leaf:last-child .face.back::after { background: linear-gradient(to right, rgba(255,255,255,.08), rgba(0,0,0,.08)); }
.leaf.turning .face::after { animation: shade 1s ease; }
@keyframes shade { 50% { background-color: rgba(0,0,0,.12); } }
#bar { position: fixed; left: 0; right: 0; bottom: 0; height: 64px; display: flex; align-items: center; justify-content: center; gap: 14px; color: #4A4238; font-size: 13px; letter-spacing: .04em; }
#bar button { width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(74,66,56,.25); background: rgba(255,255,255,.6); color: #2A241E; font-size: 18px; cursor: pointer; }
#bar button:disabled { opacity: .3; cursor: default; }
#label { min-width: 120px; text-align: center; font-variant-numeric: tabular-nums; }
#range { width: min(40vw, 260px); accent-color: #2F4A3A; }
.hint { position: fixed; top: 10px; left: 0; right: 0; text-align: center; color: rgba(60,52,44,.55); font-size: 12px; letter-spacing: .08em; transition: opacity 1s; }
</style>
</head><body class="flip">
<div id="stage"><div id="book">${leaves.join('')}</div></div>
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
    });
  }
  function apply(moving) {
    leaves.forEach(function (l, i) { l.classList.toggle('flipped', i < flipped); });
    zorder(moving);
    if (moving >= 0 && leaves[moving]) {
      var l = leaves[moving]; l.classList.add('turning');
      setTimeout(function () { l.classList.remove('turning'); zorder(-1); }, 1000);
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
    var aw = stage.clientWidth * 0.94, ah = stage.clientHeight * 0.92;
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
