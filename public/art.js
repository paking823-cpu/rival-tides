// Every picture in the game is drawn here from shapes, then baked into pixel art by pixel.js.
import { PORTS, GOODS, SHIPS, W, H } from './shared.js';
import { bake, paintGrid, sky, sea, bands, mix, hash } from './pixel.js';
import { drawFace } from './faces.js';
import { WORLDS, TONES, GLINT, recolour, sixteen } from './looks.js';
let look = 'sunny';
const PIX = {}; // name: picture address
export const SPRITES = {}; // name: canvas, for battles
const INK = '#1b2a3a';

// Player colours are real signal flags, so ships can be told apart by pattern as well as colour.
const R = '#d2402f', Y = '#f3c33c', B = '#1f4e8c', K = '#1b2a3a', w = '#ffffff';
export const FLAGS = [
  [[0, 0, 15, 20, Y], [15, 0, 15, 20, B]], [[0, 0, 15, 20, w], [15, 0, 15, 20, R]],
  [[0, 0, 30, 20, Y], [0, 5, 30, 10, B]], [[0, 0, 30, 20, R], [0, 0, 15, 10, w], [15, 10, 15, 10, w]],
  [[0, 0, 30, 20, B], [7, 5, 16, 10, w]], [[0, 0, 30, 20, Y], [15, 0, 15, 10, K], [0, 10, 15, 10, K]],
  [[0, 0, 30, 10, B], [0, 10, 30, 10, R]], [[0, 0, 30, 20, w], [12, 0, 6, 20, B], [0, 7, 30, 6, B]],
];
const flagRects = (i) => FLAGS[i % 8].map(([x, y, a, b, c]) => `<path fill="${c}" d="M${x} ${y}h${a}v${b}h${-a}z"/>`).join('');
export const flag = (i, cls = 'flag') => `<svg class="${cls}" viewBox="0 0 30 20" aria-hidden="true">${flagRects(i)}<path fill="none" stroke="${INK}" stroke-width="1.5" d="M0 0h30v20H0z"/></svg>`;

const tri = (x, y, a, b) => `M${x} ${y}L${x} ${b}Q${x + a * 0.55} ${b - 6} ${x + a} ${b}Q${x + a * 0.3} ${(y + b) / 2} ${x} ${y}z`;
const sq = (x, y, s, h) => `M${x - s} ${y}L${x + s} ${y}Q${x + s + 7} ${y + h / 2} ${x + s} ${y + h}L${x - s} ${y + h}Q${x - s + 7} ${y + h / 2} ${x - s} ${y}z`;
const HULLS = {
  cutter: 'M-34 -9L36 -11Q28 3 16 4L-24 4Q-32 2 -34 -9z',
  schooner: 'M-46 -10L50 -13Q38 3 24 5L-34 5Q-43 2 -46 -10z',
  brig: 'M-54 -15L-36 -15L-34 -11L54 -14Q42 4 28 6L-42 6Q-52 2 -54 -15z',
  galleon: 'M-62 -32L-42 -30L-38 -16L34 -15L38 -21L60 -22Q48 6 32 8L-46 8Q-60 4 -62 -32z',
  frigate: 'M-62 -19L-44 -19L-42 -14L60 -17Q48 6 32 8L-50 8Q-60 3 -62 -19z',
};
// [path, colour] pairs. The ship faces right, with the waterline at y = 0.
export function shipParts(type, sail = '#fff1bd', hull = '#7a4a2c') {
  const mast = (x, top) => [`M${x - 1} ${top}h2V-8h-2z`, INK], out = [];
  if (type === 'cutter') out.push(mast(0, -72), [tri(-2, -68, -30, -14), sail], [tri(3, -66, 33, -14), sail]);
  if (type === 'schooner') out.push(mast(-18, -70), mast(14, -76), [tri(-20, -66, -26, -15), sail], [tri(12, -72, -26, -16), sail], [tri(17, -70, 32, -17), sail]);
  if (type === 'brig') out.push(mast(-22, -80), mast(18, -84), ...[[-22, -76], [18, -80]].flatMap(([x, y]) => [[sq(x, y, 12, 24), sail], [sq(x, y + 27, 16, 30), sail]]), [tri(38, -58, 20, -18), sail]);
  if (type === 'galleon') out.push(mast(-34, -76), mast(-2, -96), mast(30, -84), ...[[-34, -72, 10, 32], [-2, -92, 14, 32], [30, -80, 11, 28]].flatMap(([x, y, s, h]) => [[sq(x, y, s, h * 0.8), sail], [sq(x, y + h * 0.9, s + 4, h), sail]]));
  if (type === 'frigate') out.push(mast(-32, -88), mast(0, -100), mast(32, -92), ...[[-32, -84], [0, -96], [32, -88]].flatMap(([x, y]) => [[sq(x, y, 9, 18), sail], [sq(x, y + 21, 12, 21), sail], [sq(x, y + 45, 14, 24), sail]]));
  out.push([HULLS[type], hull]);
  if (type !== 'cutter') out.push([`M-40 -7L40 -8V-5L-40 -4z`, type === 'frigate' ? '#fff' : Y]);
  return out;
}
export const TOPS = { cutter: [0, -72], schooner: [14, -76], brig: [18, -84], galleon: [-2, -96], frigate: [0, -100] };
const shipArt = (type, sail, hull) => `<svg viewBox="-72 -118 144 134">${shipParts(type, sail, hull).map(([d, c]) => `<path d="${d}" fill="${c}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`).join('')}</svg>`;
// A copy of a ship in the light of one island. Made once, then kept.
export function inLight(name, id) {
  const key = `${name}@${id}`, tone = look === 'real' && TONES[id]; if (!tone || !SPRITES[name]) return name;
  if (!SPRITES[key]) { const c = document.createElement('canvas'), q = SPRITES[name], g = c.getContext('2d'); c.width = q.width; c.height = q.height; g.drawImage(q, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = tone; g.fillRect(0, 0, c.width, c.height); SPRITES[key] = c; PIX[key] = c.toDataURL(); }
  return key;
}
export const isReal = () => look === 'real';
export const shipSvg = (type, f = null, small, id) => { const pic = `<image class="px" x="-72" y="-118" width="144" height="134" href="${PIX[inLight(`ship.${type}${small ? '.map' : ''}`, id)]}"/>`; return (id && look === 'real' ? `<g transform="translate(0 6) scale(1 -.42)" opacity=".26">${pic}</g>` : '') + pic
  + (f == null ? '' : `<g transform="translate(${TOPS[type][0]} ${TOPS[type][1] - 14}) scale(${small ? 1.5 : 0.8})">${flagRects(f)}<path fill="none" stroke="#2b1626" stroke-width="2.5" d="M0 0h30v20H0z"/></g>`); };
export const shipPic = (type, f) => `<svg class="shipPic" viewBox="-72 -118 144 134" aria-hidden="true">${shipSvg(type, f)}</svg>`;

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const seedOf = (id) => [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
function blob(x, y, r, rnd) {
  const n = 14, pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, q = r * (0.8 + rnd() * 0.26); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
  let d = '';
  pts.forEach((p, i) => { const q = pts[(i + 1) % n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; d += (i ? 'Q' + p.map((v) => v.toFixed(1)) + ' ' : 'M') + m.map((v) => v.toFixed(1)); });
  const p = pts[0], q = pts[1];
  return d + `Q${p.map((v) => v.toFixed(1))} ${((p[0] + q[0]) / 2).toFixed(1)},${((p[1] + q[1]) / 2).toFixed(1)}z`;
}

// The sea map: green islands with beaches, trees, hills and a small village at each harbour.
function chartArt() {
  const own = (id, svg) => (look === 'worlds' ? recolour(svg, id) : svg);
  let shoal = '', land = '', top = '';
  const tree = (x, y, k, c) => `<path d="M${x - 1.5} ${y}h3v5h-3z" fill="#7a4a2c"/><circle cx="${x}" cy="${y - 4 * k}" r="${6 * k}" fill="${c}" stroke="${INK}" stroke-width="2"/>`;
  const hill = (x, y, k) => `<path d="M${x - 15 * k} ${y}L${x - 3 * k} ${y - 22 * k}L${x + 3 * k} ${y - 20 * k}L${x + 15 * k} ${y}z" fill="#9b8f86" stroke="${INK}" stroke-width="2"/><path d="M${x - 7 * k} ${y - 14 * k}L${x - 3 * k} ${y - 22 * k}L${x + 3 * k} ${y - 20 * k}L${x + 7 * k} ${y - 12 * k}L${x} ${y - 15 * k}z" fill="#f4f0ea"/>`;
  const hut = (x, y, c) => `<path d="M${x - 6} ${y}v-8h12v8z" fill="${c}" stroke="${INK}" stroke-width="2"/><path d="M${x - 9} ${y - 7}l5 -8h8l5 8z" fill="#a63e24" stroke="${INK}" stroke-width="2"/>`;
  for (const [id, q] of Object.entries(PORTS)) {
    const s = seedOf(id), r = seeded(s + 9), a = (q.dock * Math.PI) / 180, things = [];
    shoal += `<path d="${blob(q.x, q.y, q.r * 1.5, seeded(s + 5))}" fill="#3aa9dc"/><path d="${blob(q.x, q.y, q.r * 1.3, seeded(s + 6))}" fill="#66d0e6"/>`;
    land += own(id, `<path d="${blob(q.x, q.y, q.r * 1.13, seeded(s))}" fill="#f0d890" stroke="${INK}" stroke-width="2"/><path d="${blob(q.x, q.y, q.r * 0.93, seeded(s))}" fill="#46a03c"/>`);
    // Keep the middle clear, because the name goes there.
    for (let i = 0; i < 16; i++) { const t = r() * 6.28, d = q.r * (0.5 + r() * 0.3); things.push([q.y + Math.sin(t) * d, tree(q.x + Math.cos(t) * d, q.y + Math.sin(t) * d, 0.8 + r() * 0.4, ['#2c9440', '#46b548', '#2f8a35'][i % 3])]); }
    things.push([q.y - q.r * 0.3, hill(q.x - q.r * 0.25, q.y - q.r * 0.3, 1)], [q.y - q.r * 0.26, hill(q.x + q.r * 0.15, q.y - q.r * 0.26, 0.75)]);
    for (const [k, c] of [[-0.3, '#f7d9a0'], [0.05, '#f2a0b4'], [0.4, '#a9d6ea']]) things.push([q.y + Math.sin(a + k) * q.r * 0.76 + 3, hut(q.x + Math.cos(a + k) * q.r * 0.76, q.y + Math.sin(a + k) * q.r * 0.76 + 3, c)]);
    top += own(id, things.sort((m, n) => m[0] - n[0]).map((t) => t[1]).join(''));
    top += `<path d="M${q.x + Math.cos(a) * q.r * 0.9} ${q.y + Math.sin(a) * q.r * 0.9}L${q.x + Math.cos(a) * (q.r + 13)} ${q.y + Math.sin(a) * (q.r + 13)}" stroke="#8a5426" stroke-width="6"/>`;
  }
  const coast = ['M1000 455Q960 470 950 505Q900 500 880 535Q820 528 790 560Q740 556 715 590Q690 596 680 620V700H1100V455z', 'M0 215Q34 225 30 262Q58 290 40 330Q62 372 34 402Q40 436 0 450H-90V215z'];
  for (const c of coast) { shoal += `<path d="${c}" fill="#3aa9dc" stroke="#3aa9dc" stroke-width="44"/><path d="${c}" fill="#66d0e6" stroke="#66d0e6" stroke-width="24"/>`; land += `<path d="${c}" fill="#46a03c" stroke="${INK}" stroke-width="13"/><path d="${c}" fill="#46a03c" stroke="#f0d890" stroke-width="9"/>`; }
  const r = seeded(77);
  for (let i = 0; i < 34; i++) { const x = 770 + r() * 225, y = 600 - r() * ((x - 730) * 0.42); top += tree(x, y, 1 + r() * 0.5, ['#2c9440', '#46b548', '#2f8a35'][i % 3]); }
  top += hill(930, 590, 1.6) + hill(972, 560, 1.3) + tree(12, 300, 1.1, '#2c9440') + tree(24, 340, 1.2, '#46b548') + tree(12, 385, 1.1, '#2f8a35') + tree(20, 262, 1, '#46b548');
  let edge = '';
  for (let i = 0; i < 25; i++) edge += `<path fill="${i % 2 ? '#fff3c0' : '#4a2413'}" d="M${i * 40} 0h40v8h-40zM${i * 40} ${H - 8}h40v8h-40z"/>`;
  for (let i = 0; i < 16; i++) edge += `<path fill="${i % 2 ? '#4a2413' : '#fff3c0'}" d="M0 ${i * 40}h8v40h-8zM${W - 8} ${i * 40}h8v40h-8z"/>`;
  return `<svg viewBox="0 0 ${W} ${H}">${shoal}${land}${top}<g transform="translate(680 420)" stroke="${INK}" stroke-width="2.4"><path d="M0 -44L9 -9L44 0L9 9L0 44L-9 9L-44 0L-9 -9z" fill="#ffd34d"/><path d="M0 -44L9 -9L0 0zM44 0L9 9L0 0zM0 44L-9 9L0 0zM-44 0L-9 -9L0 0z" fill="#c8452b"/></g>${edge}</svg>`;
}
export const skyOf = (id) => (look === 'worlds' && WORLDS[id]) || {};
export const endPixel = () => (look === 'computer' ? sixteen : (c) => c);
export const chartBase = () => `<path fill="${look === 'real' ? '#1a5a94' : '#2478c0'}" d="M-1500 -1500H2500V2200H-1500z"/><image class="px" width="${W}" height="${H}" href="${PIX.chart}"/><text class="sea" transform="translate(238 228)">THE GILDED SEA</text>`;

// ---- people ----
const KEEPERS = { market: '0-3-5-2-0-7-8-5', tavern: '0-1-8-3-0-3-5-0', governor: '1-6-3-5-3-4-6-6', yard: '1-2-0-1-6-3-2-7', bank: '0-7-7-5-0-0-6-4', lender: '1-3-2-0-2-5-1-2', store: '2-5-6-0-0-0-7-3' };
let faceSize = [80, 93, {}];
// A face is made the first time somebody needs it, then put into every picture that waits for it.
export function portrait(key) {
  const spec = KEEPERS[key] || key, name = `face.${spec}`;
  if (PIX[name] === undefined) { PIX[name] = ''; bake(drawFace(spec), ...faceSize).then((c) => { PIX[name] = c.toDataURL(); for (const e of document.querySelectorAll(`[data-face="${spec}"]`)) e.src = PIX[name]; }); }
  return `<img class="face" data-face="${spec}"${PIX[name] ? ` src="${PIX[name]}"` : ''} alt="">`;
}

// ---- harbour scenes ----
const LOOKS = { // three wall colours for each harbour
  gull: ['#fbe08a', '#f3b7a4', '#a9d6ea'], ember: ['#f6c25f', '#ef8f6b', '#f8e3b0'], moss: ['#f4ead0', '#b9a1d8', '#f3c04f'], coral: ['#f7a8c4', '#fff', '#f08a5c'],
  thorn: ['#c9b3ea', '#f6d774', '#e0637a'], sable: ['#8fd0ea', '#f5e6b8', '#e8875a'], lantern: ['#ffe07a', '#7fc2e8', '#f2a0b4'], bell: ['#9fdcc4', '#f7d9a0', '#7c9be0'],
};
const p = (d, c, sw = 2) => `<path d="${d}" fill="${c}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
const win = (x, y, c = '#33506a') => p(`M${x - 6} ${y}v-13q6 -7 12 0v13z`, c, 1.5);
const door = (x, h = 28) => p(`M${x - 9} 0v${-h}q9 -9 18 0V0z`, '#5b3826', 1.5);
const BUILD = { // drawn with the ground at y = 0
  market: (a) => p('M-62 0V-62H62V0z', a[0]) + p('M-70 -62L-52 -92H52L70 -62z', R) + [-46, 0, 46].map((x) => win(x, -36)).join('')
    + [0, 1, 2, 3, 4, 5].map((i) => p(`M${-66 + i * 22} -30h22v8q-11 9 -22 0z`, i % 2 ? '#fff' : R, 1.5)).join('') + p('M-50 0v-13h24v13zM-20 0v-9h20v9zM14 0v-14h26v14z', '#c58f4a', 1.5),
  tavern: (a) => p('M-46 0V-80H46V0z', a[1]) + p('M-54 -80L-30 -114H30L54 -80z', '#a63e24') + p('M18 -108v-18h11v18z', '#a3553f', 1.5) + [-26, 26].map((x) => win(x, -52, Y)).join('') + win(-26, -14, Y) + door(8, 32)
    + p('M46 -58h18v3H46z', INK, 1) + p('M54 -54h13v16h-13zM67 -50h5v8h-5', Y, 1.5),
  yard: () => p('M-70 0L-58 -12H56L68 0z', '#9c6b41') + [-42, -20, 2, 24, 44].map((x) => p(`M${x} -12Q${x - 13} -40 ${x - 4} -52h4Q${x - 5} -36 ${x + 5} -12z`, '#c58f4a', 1.5)).join('') + p('M-56 -50H54v6H-56z', '#7a4a2c', 1.5) + p('M52 0V-118h7V0z', '#7a4a2c') + p('M59 -118L-10 -96l-2 -5L52 -126z', '#7a4a2c') + p('M-8 -96h2v26h-2z', INK, 1) + p('M-16 -70h18v12h-18z', '#c58f4a', 1.5),
  bank: () => p('M-54 0V-10H54V0z', '#d8dcd8') + p('M-46 -10V-66H46V-10z', '#f4f5f0') + [-38, -16, 6, 28].map((x) => p(`M${x} -10v-54h10v54z`, '#fff', 1.5)).join('') + p('M-56 -66H56L0 -98z', '#7fa8a0') + `<circle cx="0" cy="-77" r="7" fill="${Y}" stroke="${INK}" stroke-width="1.5"/>`,
  lender: (a) => p('M-26 0V-104H26V0z', a[2]) + p('M-32 -104L0 -140L32 -104z', '#8c2f22') + win(-10, -74) + win(12, -74) + win(-10, -44, Y) + door(10, 30) + [[-38, -58], [-46, -44], [-30, -44]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${Y}" stroke="${INK}" stroke-width="1.5"/>`).join(''),
  store: (a) => p('M-52 0V-70L0 -104L52 -70V0z', a[1]) + p('M-58 -66L0 -106L58 -66L54 -60L0 -96L-54 -60z', '#8c2f22') + p('M-24 0V-46H24V0z', '#7a4a2c') + p('M-24 -46L24 0M24 -46L-24 0', 'none', 2) + p('M-3 -90h6v-10h-6z', INK, 1) + win(0, -58),
  governor: (a) => p('M-76 0V-50H76V0z', a[0]) + p('M-82 -50H82V-58H-82z', '#fff') + p('M-30 0V-74H30V0z', '#fff') + p('M-34 -74Q0 -120 34 -74z', '#4f9a93') + p('M-1 -98h2v-34h-2z', INK, 1) + p('M1 -132h26l-7 7l7 7H1z', '#b02a78', 1.5) + [-60, -44, 44, 60].map((x) => win(x, -20)).join('') + door(0, 36),
};
export const PLACES = { market: 'Market', tavern: 'Tavern', governor: 'Governor', yard: 'Shipyard', bank: 'Bank', lender: 'Moneylender', store: 'Warehouse' };

const bush = (x, y, r, c) => p(`M${x - r} ${y}q${-r * 0.35} ${-r * 0.7} ${r * 0.45} ${-r * 0.75}q${r * 0.1} ${-r * 0.75} ${r * 0.75} ${-r * 0.5}q${r * 0.7} ${-r * 0.3} ${r * 0.7} ${r * 0.5}q${r * 0.6} ${r * 0.15} ${r * 0.1} ${r * 0.75}z`, c, 1.8);
const palm = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${p('M-4 0Q2 -40 12 -76L18 -75Q10 -38 6 0z', '#9a6a35')}${[[-40, -78], [-28, -104], [14, -116], [56, -100], [62, -72]].map(([a, b]) => p(`M15 -76Q${(a + 15) / 2} ${b - 14} ${a} ${b + 16}Q${(a + 22) / 2} ${b + 8} 15 -76z`, '#3fa03a', 1.6)).join('')}</g>`;
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const SIZE = { w: 400, h: 248 };
let harbourPlan = {}; // where the buildings stand, for clicks and signs
function harbourArt(id) {
  const walls = LOOKS[id], rnd = seeded(seedOf(id)), row = ['market', 'tavern', ...PORTS[id].has];
  const ridge = (y, amp, c) => { let d = `M0 ${y}`; for (let x = 0; x <= 1000; x += 125) d += `Q${x + 40} ${(y - amp * (0.4 + rnd())).toFixed(0)} ${x + 125} ${(y - amp * rnd() * 0.5).toFixed(0)}`; return p(d + 'V430H0z', c, 1.8); };
  const spots = (harbourPlan[id] = []);
  let s = '<svg viewBox="0 0 1000 620">';
  for (let i = 0; i < 4; i++) { const x = 20 + i * 270 + rnd() * 90, y = 60 + rnd() * 70; s += `<g fill="#fff"><ellipse cx="${x + 60}" cy="${y}" rx="78" ry="18"/><circle cx="${x + 30}" cy="${y - 14}" r="24"/><circle cx="${x + 66}" cy="${y - 26}" r="33"/><circle cx="${x + 102}" cy="${y - 10}" r="21"/></g>`; }
  const world = look === 'worlds' ? WORLDS[id] : {};
  if (world.cloud) s = s.replaceAll('<g fill="#fff">', `<g fill="${world.cloud}">`);
  s += world.top || '';
  s += ridge(250, 120, '#2f8f5b') + ridge(318, 90, '#3aa84a');
  s += world.hill || '';
  for (let i = 0; i < 40; i++) { const y = 262 + i * 3.4; s += bush(rnd() * 1000, y, 20 + rnd() * 20, ['#2c9440', '#46b548', '#7cc84a'][i % 3]); }
  const spot = (kind, x, y, k) => {
    spots.push({ kind, x, y, top: { market: 92, tavern: 126, yard: 126, bank: 98, lender: 140, store: 106, governor: 132 }[kind] * k + 10 });
    return `<g transform="translate(${x} ${y}) scale(${k})">${BUILD[kind](walls)}</g>`;
  };
  const step = 920 / row.length, gx = 40 + step * (row.length > 5 ? 3 : 2);
  s += `<path d="M${gx - 16} 262Q${gx + 90} 320 ${gx - 20} 352T${gx + 20} 440H${gx + 80}Q${gx - 10} 392 ${gx + 60} 350T${gx + 18} 262z" fill="#e6c878" stroke="${INK}" stroke-width="1.8"/>` + spot('governor', gx, 256, 0.95);
  for (let i = 0; i < 12; i++) s += bush(i * 88 + rnd() * 40 - 20, 424, 26 + rnd() * 16, i % 2 ? '#35a044' : '#5bbd48');
  s += p('M0 418H1000V438H0z', '#c58b45');
  for (let x = 0; x < 1000; x += 34) s += `<path d="M${x} 418v20" stroke="${INK}" opacity=".5"/>`;
  for (let x = 14; x < 1000; x += 62) s += p(`M${x} 432h13v52h-13z`, '#8a5426', 1.6);
  s += p('M770 492Q860 470 1000 462V640H930Q900 540 770 492z', '#f6dc96') + palm(945, 520, 1.15) + palm(30, 430, 1.05);
  row.forEach((k, i) => { s += spot(k, 40 + step * (i + 0.5), 420, 1.12); });
  s += world.sunk || '';
  if (world.night) s = s.replaceAll('#33506a', '#ffd86a');
  if (world.leaf) s = recolour(s, id);
  return s + '</svg>';
}

// Sky above the hills, sea below the pier.
const harbourFill = (id) => (x, y, w, h) => {
  const own = look === 'worlds' ? WORLDS[id] : {};
  if (own.night && y < h * 0.5 && hash(x, y) < 0.006) return hash(y, x) < 0.4 ? 0xfff6d0 : 0x9cb4e8;
  return y < h * 0.71 ? sky(y / (h * 0.6), x, y, own.sky) : sea((y - h * 0.71) / (h * 0.32), x, y, own.sea);
};
// Lamplight around each building, and its broken reflection on the water.
function lamps(id, w, h) {
  const k = w / 1000, spots = [...harbourPlan[id].map((q) => [q.x * k, (q.y - 40) * k]), [866 * k, 122 * k]];
  return (c, x, y) => {
    let glow = 0;
    for (const [a, b] of spots) { glow = Math.max(glow, 1 - Math.hypot(x - a, y - b) / 34); if (y > h * 0.72 && b > h * 0.5 && Math.abs(x - a) < 5 + (y % 5) && y % 3 && hash(x >> 2, y) < 0.62 - (y / h - 0.72) * 2) return mix(c, 0xffc45c, 0.6); }
    return glow > 0 && y < h * 0.72 ? mix(c, 0xffa040, bands([0, 0.1, 0.22, 0.34], glow, x, y)) : c;
  };
}
export function harbour(id, ships, wide) {
  let s = `<svg class="harbour" viewBox="0 0 1000 620" preserveAspectRatio="xMidYMax ${wide ? 'slice' : 'meet'}"><path fill="${look === 'computer' ? '#2f63d0' : hex(skyOf(id).sky?.[0] ?? 0x3f7fe0)}" d="M0 -2000H1000V2H0z"/><image class="px" width="1000" height="620" href="${PIX[`port.${id}`]}"/>`;
  if (look === 'real') { // the picture has extra sky on top, and the water sparkles
    const r = seeded(seedOf(id)); let shine = '';
    for (let i = 0; i < 26; i++) { const y = 478 + r() * 134, x = r() * (y < 520 ? 700 : 800); shine += `<path class="glint" style="animation-delay:${(-r() * 5).toFixed(1)}s" fill="${GLINT[id]}" d="M${x.toFixed(0)} ${y.toFixed(0)}h${(6 + (y - 470) * 0.09).toFixed(0)}v2h-${(6 + (y - 470) * 0.09).toFixed(0)}z"/>`; }
    s = `<svg class="harbour" viewBox="0 0 1000 620" preserveAspectRatio="xMidYMax ${wide || innerWidth <= 640 ? 'slice' : 'meet'}"><path fill="${tops[id]}" d="M0 -2000H1000V0H0z"/><image class="px" y="-213.3" width="1000" height="833.3" preserveAspectRatio="none" href="${PIX[`port.${id}`]}"/>${shine}`;
  }
  for (const { kind, x, y, top } of harbourPlan[id]) {
    s += `<g class="spot" role="button" tabindex="0" data-ui="open:${kind}" aria-label="${PLACES[kind]}" transform="translate(${x} ${y})"><path class="hit" d="M-78 0V${-top}H78V0z"/><g class="sign" transform="translate(0 ${-top})"><path class="edge" d="M-66 -28h132v4h4v24h-4v4h-132v-4h-4v-24h4z"/><path class="board" d="M-66 -24h132v24h-132z"/><path class="shine" d="M-66 -24h132v3h-132z"/><text y="-5">${PLACES[kind]}</text></g></g>`;
  }
  ships.slice(0, 8).forEach((q, i) => {
    s += `<g transform="translate(${400 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 122} ${566 + (i % 2) * 14}) scale(${i ? 1 : 1.25})"><g class="bob" style="animation-delay:${-i * 0.7}s">${shipSvg(q.ship, q.flag, false, id)}</g></g><text class="shipName" x="${400 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 122}" y="${598 + (i % 2) * 12}">${q.label}</text>`;
  });
  return s + '</svg>';
}

// ---- goods ----
const o = (d, c, sw = 2.6) => `<path d="${d}" fill="${c}" stroke="#22150f" stroke-width="${sw}" stroke-linejoin="round"/>`;
const GOOD_ART = {
  salt: o('M8 32Q3 20 11 13H25Q33 20 28 32z', '#efe6d2') + o('M12 13L9 5H27L24 13z', '#d9c9a4') + o('M11 12h14v3h-14z', '#b5472c', 1.6) + o('M14 20h8v7h-8z', '#fff', 1.6),
  timber: [[4, 22], [13, 22], [9, 13]].map(([x, y]) => o(`M${x + 5} ${y}h15v9h-15z`, '#9c6b41') + `<circle cx="${x + 5}" cy="${y + 4.5}" r="4.8" fill="#eec283" stroke="#22150f" stroke-width="2.4"/>`).join(''),
  oil: o('M13 3h10v4h-10z', '#8d8d99') + o('M9 7h18v4h-18z', '#f3c33c') + o('M10 11h16v15h-16z', '#bfeaf0') + o('M15 25q-3 -6 3 -11q6 5 3 11z', '#f08a2c', 1.6) + o('M7 26h22v6h-22z', '#f3c33c'),
  spice: o('M9 18Q18 2 27 18z', '#e0662a') + o('M3 18H33Q31 32 18 32Q5 32 3 18z', '#4f7fc0') + o('M5 21h26v3h-26z', '#f3e3b0', 1),
  silk: o('M5 9H27V29H5z', '#c04fa8') + o('M5 14h22v4h-22z', '#f0a0dc', 1.2) + o('M27 9q8 5 4 12q3 6 -4 8z', '#8c2f86') + o('M5 23h22v2h-22z', '#f0a0dc', 1),
  powder: o('M9 5H27Q32 18 27 32H9Q4 18 9 5z', '#6d5140') + o('M6 11h24v4h-24z', '#a9adb8', 1.4) + o('M6 23h24v4h-24z', '#a9adb8', 1.4) + o('M15 16h6v6h-6z', '#d2402f', 1.4),
  rum: o('M15 3h6v4h-6z', '#c58f4a') + o('M15 7h6v7q7 3 7 8v10h-20v-10q0 -5 7 -8z', '#3c2a4a') + o('M9 21h18v7h-18z', '#f3e3b0', 1.4) + o('M15 23h6v3h-6z', '#d2402f', 0.1),
};
export const icon = (g) => `<img class="icon" src="${PIX[`good.${g}`]}" alt="">`;

// Bakes everything once, before the first screen shows.
const tops = {}; // the colour of the sky at the very top of each picture
const picture = async (name) => { const q = new Image(); q.src = `art/${name}.png`; await q.decode(); SPRITES[name] = q; PIX[name] = q.src; return q; };
async function loadReal() {
  const types = Object.keys(SHIPS), ids = Object.keys(PORTS), plan = fetch('art/plan.json').then((r) => r.json());
  await Promise.all([picture('chart'), ...ids.map(async (id) => { const q = await picture(`port.${id}`), c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(q, 0, 0, q.width, 2, 0, 0, 1, 1); tops[id] = `rgb(${[...g.getImageData(0, 0, 1, 1).data].slice(0, 3)})`; }),
    ...types.flatMap((t) => ['ship', 'npc'].flatMap((who) => ['', '.near', '.far', '.map'].map((k) => picture(`${who}.${t}${k}`))))]);
  harbourPlan = await plan;
  for (const id of ids) picture(`sea.${id}`).catch(() => {}); // battles fall back to the drawn sea until these arrive
}
export async function loadArt(name) {
  look = name;
  const computer = look === 'computer', small = computer ? 0.68 : 1, flat = computer ? { plain: true, over: sixteen } : {};
  const jobs = [], keep = (name, c) => { SPRITES[name] = c; PIX[name] = c.toDataURL(); }, add = (name, svg, w, h, opt) => jobs.push(bake(svg, w, h, opt).then((c) => keep(name, c)));
  const real = look === 'real', soft = real ? { relief: true } : flat;
  if (real) jobs.push(loadReal());
  else {
  for (const id of Object.keys(PORTS)) {
    const own = look === 'worlds' ? WORLDS[id] : {}, art = harbourArt(id), w = Math.round(SIZE.w * small), h = Math.round(SIZE.h * small), lamp = own.night && lamps(id, w, h);
    add(`port.${id}`, art, w, h, { under: harbourFill(id), light: own.light, over: lamp || (own.air && ((c, x, y) => own.air(c, x, y, h))), ...flat });
  }
  add('chart', chartArt(), 500 * small, 310 * small, { ...flat, under: (x, y) => { const n = hash(Math.floor((x + (y >> 2) * 5) / 6), y); return n < 0.012 ? 0x7cc4ee : n > 0.99 ? 0x1f68ac : bands([0x2f8ad0, 0x2478c0], Math.hypot(x - 250, y - 155) / 330, x, y); } });
  for (const t of Object.keys(SHIPS)) {
    for (const [who, art] of [['ship', shipArt(t)], ['npc', shipArt(t, '#3a3a4c', '#3c2519')]]) { add(`${who}.${t}`, art, 72, 67, flat); add(`${who}.${t}.far`, art, 52, 48, flat); }
    add(`ship.${t}.map`, shipArt(t), 36, 34, flat);
  }
  }
  faceSize = [(real ? 80 : 60) * small, (real ? 93 : 70) * small, flat];
  for (const k of Object.keys(KEEPERS)) portrait(k);
  for (const g of Object.keys(GOODS)) add(`good.${g}`, `<svg viewBox="0 0 36 36">${GOOD_ART[g]}</svg>`, real ? 24 : 18, real ? 24 : 18, soft);
  await Promise.all(jobs);
  // The page's own materials: planks, paper and the carved frame.
  const wood = paintGrid(64, 64, (x, y) => { const q = x % 16, n = Math.floor(x / 16), joint = (y + n * 23) % 64; if (q === 0 || joint === 0) return 0x4a2114; const b = [0x9a5527, 0x8d4c22, 0xa25c2b, 0x934f24][n]; return q === 1 || joint === 1 ? mix(b, 0xffc070, 0.25) : hash(x, y >> 3) < 0.16 ? mix(b, 0x3a140a, 0.18) : b; });
  const paper = paintGrid(48, 48, (x, y) => { const n = hash(x, y); return n < 0.018 ? 0xf0cd84 : n > 0.985 ? 0xfff6cf : 0xffe7ab; });
  const RING = [0x4a2114, 0xf7b65c, 0xd98838, 0xc4742c, 0x8d451c, 0x4a2114];
  const frame = paintGrid(18, 18, (x, y) => { const a = Math.min(x, 17 - x), b = Math.min(y, 17 - y), d = Math.min(a, b); if (a + b < 1) return -1; if (d > 5) return -1; if (a < 6 && b < 6 && a > 0 && b > 0 && a < 5 && b < 5) return a === 1 || b === 1 ? 0xffe08a : a === 4 || b === 4 ? 0xa85a20 : 0xf0a63c; return RING[d]; });
  const made = computer ? {
    wood: paintGrid(16, 16, (x, y) => 0x0d0b1a), paper: paintGrid(8, 8, () => 0x1f2a6b),
    frame: paintGrid(18, 18, (x, y) => { const d = Math.min(x, 17 - x, y, 17 - y); return d > 5 ? -1 : [0x0d0b1a, 0x5fd0f0, 0x5fd0f0, 0x0d0b1a, 0x2f63d0, 0x1f2a6b][d]; }),
  } : { wood, paper, frame };
  for (const [k, c] of Object.entries(made)) document.documentElement.style.setProperty(`--${k}`, `url(${c.toDataURL()})`);
}
