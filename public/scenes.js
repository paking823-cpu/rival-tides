// Moves between scenes without a cut. A copy of the old scene stays on top and flies away
// while the new one settles underneath, so the screen is never empty.
import { W, H } from './shared.js';
const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)');
let shown = null, panelKey = '', panelCopy = null;
// Copies cannot be pressed. Pages and windows keep their ids for their styles, and stand later in the page than the real ones.
const strip = (box, ids) => { for (const e of [box, ...box.querySelectorAll('*')]) for (const a of [ids ? 'x' : 'id', 'data-ui', 'data-do', 'data-buy', 'data-sell', 'tabindex', 'role']) e.removeAttribute?.(a); box.inert = true; return box; };
// Every move also has a hard end, so a browser that stops drawing can never leave a scene half zoomed.
const go = (el, frames, ms, easing = 'cubic-bezier(.45,.05,.25,1)') => { const a = el.animate(frames, { duration: ms, easing, fill: 'both' }); setTimeout(() => { if (a.playState !== 'idle' && a.playState !== 'finished') a.finish(); }, ms + 400); return a; };
// A place on the sea chart, as a point inside the stage.
function point(p) { const s = $('stage'), w = s.clientWidth, h = s.clientHeight, k = Math.min(w / W, h / H); return `${(w - W * k) / 2 + p.x * k}px ${(h - H * k) / 2 - (parseFloat(s.style.getPropertyValue('--lift')) || 0) + p.y * k}px`; }
const kind = (key) => key.split(':')[0];

// Call before drawing. Returns what to call after drawing, or nothing when the scene is the same.
export function leaving(key, spot) {
  const from = shown; if (from === key) return null;
  shown = key; if (!from || $('game').hidden || document.hidden) return null; // browsers pause movement in hidden tabs
  const ghost = document.createElement('div'); ghost.className = 'ghost';
  if (from === 'fight') { const c = $('fight'), k = document.createElement('canvas'); k.width = c.width; k.height = c.height; if (c.width && c.height) k.getContext('2d').drawImage(c, 0, 0); ghost.append(k); }
  else { const old = $('scene').firstElementChild; if (!old) return null; const k = old.cloneNode(true); k.style.marginLeft = `${-$('scene').scrollLeft}px`; ghost.append(strip(k)); }
  return () => {
    for (const g of document.querySelectorAll('.ghost')) g.remove();
    $('fight').before(ghost); if (key === 'fight') $('fight').after(ghost);
    const now = key === 'fight' ? $('fight') : $('scene'), done = (a, b) => { a.onfinish = () => ghost.remove(); b.onfinish = () => { b.cancel(); now.style.transformOrigin = ''; }; };
    if (calm.matches) return done(go(ghost, [{ opacity: 1 }, { opacity: 0 }], 250), go(now, [{ opacity: 1 }, { opacity: 1 }], 250));
    const a = kind(from), b = kind(key), at = point(spot); ghost.style.transformOrigin = now.style.transformOrigin = at;
    const out = { transform: 'scale(1)', opacity: 1 };
    if (b === 'map') done(go(ghost, [{ ...out, clipPath: 'circle(75% at 50% 50%)' }, { transform: 'scale(.55)', opacity: 0.95, clipPath: 'circle(30% at 50% 50%)', offset: 0.4 }, { transform: 'scale(.12)', opacity: 0, clipPath: 'circle(24% at 50% 50%)' }], 850), go(now, [{ transform: 'scale(4)' }, { transform: 'scale(1)' }], 850));
    else if (a === 'map') done(go(ghost, [out, { transform: 'scale(3)', opacity: 0.95, offset: 0.55 }, { transform: 'scale(5)', opacity: 0 }], 850, 'cubic-bezier(.5,0,.6,1)'), go(now, [{ transform: 'scale(1.35)' }, { transform: 'scale(1.35)', offset: 0.3 }, { transform: 'scale(1)' }], 1100, 'cubic-bezier(.2,.6,.3,1)'));
    else { ghost.style.transformOrigin = now.style.transformOrigin = '50% 60%'; done(go(ghost, [out, { transform: 'scale(1.18)', opacity: 0 }], 1000, 'ease-in-out'), go(now, [{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 1200, 'cubic-bezier(.2,.6,.3,1)')); }
  };
}
export const forget = () => { shown = null; };
// Leaving the tab in the middle of a move ends the move at once.
document.addEventListener('visibilitychange', () => { if (document.hidden) for (const a of document.getAnimations()) if (a.effect?.target?.matches?.('.ghost,.leaving,.gone,#scene,#fight,#panel')) a.finish(); });

// Windows rise in when opened and fade when closed. Price changes inside them do not replay this.
export function windowChanged(key, before) {
  if (key === panelKey) return; panelKey = key; if (document.hidden) return;
  const box = $('panel'); panelCopy?.remove(); panelCopy = null;
  if (!key && before) {
    panelCopy = strip(before, true); box.after(panelCopy); const mine = panelCopy;
    go(mine, [{ opacity: 1 }, { opacity: 0, transform: calm.matches ? 'none' : 'translateY(8px)' }], 170).onfinish = () => mine.remove();
  } else if (key) go(box, [{ opacity: 0, transform: calm.matches ? 'none' : 'translateY(12px)' }, { opacity: 1, transform: 'none' }], 220).onfinish = (e) => e.target.cancel();
}
// Between the start pages and the game.
export function pageChanged(from, to) {
  if (document.hidden) { from.hidden = true; to.hidden = false; return; }
  const copy = document.createElement('div'); copy.className = 'leaving'; copy.append(strip(from.cloneNode(true), true)); from.hidden = true; to.hidden = false;
  document.body.append(copy); go(copy, [{ opacity: 1 }, { opacity: 0 }], 550, 'ease-in-out').onfinish = () => copy.remove();
}
