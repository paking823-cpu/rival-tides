// Three looks for the same game. "sunny" is one bright day, "worlds" gives each island its own place
// and light, and "computer" uses 16 colours only, like an old home computer.
import { mix, hash, bands, addStuff } from './pixel.js';
export const LOOKS_LIST = { real: 'Real light', sunny: 'Sunny harbour', worlds: 'Eight worlds', computer: 'Old computer' };

// Real light: the pictures in art/ come from 3D scenes (see tools/studio). Ships are tinted to match each island.
export const TONES = { ember: 'rgba(96,30,24,.34)', moss: 'rgba(150,186,176,.2)', coral: 'rgba(206,96,96,.2)', thorn: 'rgba(214,130,50,.14)', lantern: 'rgba(14,24,64,.52)', bell: 'rgba(58,74,88,.42)' };
export const GLINT = { gull: '#d8f0ff', ember: '#ffb070', moss: '#e4f8ec', coral: '#ffe0d0', thorn: '#ffeccc', sable: '#ffffff', lantern: '#ffcf7c', bell: '#b8c8d0' };
const mul = (c, r, g, b) => (Math.min(255, (c >> 16) * r) << 16) | (Math.min(255, ((c >> 8) & 255) * g) << 8) | Math.min(255, (c & 255) * b);
const FAR = ['#2f8f5b'], DARK = ['#2c9440', '#2f8a35', '#35a044'], MID = ['#3aa84a', '#46b548', '#46a03c', '#3fa03a', '#5bbd48'], LIGHT = ['#7cc84a', '#64b545'], SAND = ['#f6dc96', '#e6c878', '#f0d890'];
const o = (d, c, sw = 2) => `<path d="${d}" fill="${c}" stroke="#1b2a3a" stroke-width="${sw}" stroke-linejoin="round"/>`;

// leaf: far hills, dark, middle, light. top: something only this island has. air: what hangs in front of it all.
export const WORLDS = {
  gull: {},
  ember: { // under a live volcano, at dusk
    leaf: ['#4a2f3f', '#54333a', '#6e4038', '#94523a'], sand: ['#6b5560', '#57434f', '#6b5560'], cloud: '#6b3a4c',
    sky: [0x2a1636, 0x4a1c42, 0x7c2844, 0xb83c3c, 0xe8692e, 0xffa83c], sea: [0xf08a4a, 0xa8485a, 0x6e3560, 0x4c2a5a, 0x38224e, 0x2a1b40],
    top: o('M560 330L690 128L722 140L752 122L920 330z', '#3c2836') + o('M690 128L722 140L752 122L742 152L758 214L734 176L722 262L708 170L690 196L700 150z', '#ff8a2c', 1.4) + '<path d="M700 116q-14 -34 14 -52q-10 -30 26 -44q34 6 26 36q22 18 2 40q-4 18 -26 22z" fill="#5a3246"/>',
    light: (c) => mul(c, 1.06, 0.82, 0.8), air: (c, x, y, h) => (y < h * 0.72 && hash(x, y) < 0.0035 ? (hash(y, x) < 0.5 ? 0xffb84a : 0xff7a2c) : c),
  },
  moss: { // a wet green morning that never quite clears
    leaf: ['#5c9c8c', '#2c7058', '#3f8a58', '#86b85c'], sand: ['#cfd0a0', '#b0b888', '#cfd0a0'], cloud: '#e6f2e4',
    sky: [0x86b8b0, 0x98c6b8, 0xaed4c0, 0xc4e0cc, 0xd8ecd8, 0xecf6e4], sea: [0xc4ead4, 0x84ccb4, 0x58b0a0, 0x3f9690, 0x317f80, 0x286a70],
    air: (c, x, y, h) => { const f = y / h, m = Math.max(0, 1 - Math.abs(f - 0.43) / 0.07) * 0.8 + Math.max(0, 1 - Math.abs(f - 0.6) / 0.04) * 0.45; return bands([0, 1], m * (0.6 + 0.5 * Math.sin(x / 23 + f * 9)), x, y) ? mix(c, 0xeef8ea, 0.6) : c; },
  },
  coral: { // pink evening over a reef
    leaf: ['#7a5a9a', '#3a7a70', '#4c9a78', '#a8b85a'], sand: ['#ffc4a8', '#f0a890', '#ffc4a8'], cloud: '#ffd8dc',
    sky: [0x6a5ac0, 0x9468c8, 0xc87cc4, 0xf294b0, 0xffb8a0, 0xffdca4], sea: [0xffe0c0, 0x8ce0d8, 0x4cc0cc, 0x3c9cc4, 0x4478b8, 0x4c5ca4],
    top: '<path d="M452 330a74 74 0 0 1 148 0z" fill="#fff0b8" transform="translate(-230 -64) "/>', light: (c) => mul(c, 1.06, 0.93, 0.96),
    air: (c, x, y, h) => (y > h * 0.82 && hash(x >> 2, y >> 1) < 0.045 ? [0xff7a9a, 0xffa86a, 0xd86ac0][(x + y) % 3] : c),
  },
  thorn: { // always autumn
    leaf: ['#a8703c', '#b8442c', '#e0802c', '#f4bc3c'], sand: ['#e8cc88', '#c8a060', '#e8cc88'], cloud: '#fff4dc',
    sky: [0x5c98c8, 0x7cb0d4, 0xa0c8dc, 0xc8dcd8, 0xeee6c0, 0xfff0c0], sea: [0xd8ecd0, 0x7cc4c8, 0x4c9cb4, 0x3a80a0, 0x306a8c, 0x285678],
    air: (c, x, y, h) => (hash(x >> 1, y) < 0.0022 ? [0xe0562c, 0xf4a83c][x & 1] : c),
  },
  sable: { // black sand under the hardest sun
    leaf: ['#3c8a7c', '#1f7a5c', '#34a06a', '#9cd45c'], sand: ['#3a3848', '#4c4a5c', '#3a3848'], cloud: '#ffffff',
    sky: [0x0c78c8, 0x1c94dc, 0x38b0ec, 0x68ccf4, 0xa0e4f8, 0xe0f8f0], sea: [0xb0fce8, 0x4ce8dc, 0x1cc8d4, 0x149cc4, 0x1474a8, 0x145488],
    top: '<path d="M856 40h28v-14h28v14h28v28h14v28h-14v28h-28v14h-28v-14h-28v-28h-14v-28h14z" fill="#fff6b0" transform="translate(-60 0)"/>', light: (c) => mul(c, 1.05, 1.04, 0.96),
  },
  lantern: { // the island that keeps the lamps lit
    leaf: ['#3c5a86', '#2f6a78', '#3c8078', '#6aa080'], sand: ['#c0a884', '#a08c78', '#c0a884'], cloud: '#3c4c8c', night: true,
    sky: [0x0e1238, 0x141c4c, 0x1c2a64, 0x283c7c, 0x385494, 0x4c70a8], sea: [0x4c78b0, 0x305a98, 0x244680, 0x1c376c, 0x162c5a, 0x12234a],
    top: '<circle cx="150" cy="96" r="38" fill="#fff2c4"/><circle cx="168" cy="86" r="33" fill="#1c2a64"/><path d="M856 122L300 52V102z" fill="#6c7cb0"/>',
    hill: '<g transform="translate(0 -68)">' + o('M842 330L850 206H882L890 330z', '#f0e8e0') + o('M845 290l2 -30h38l2 30z', '#c8443c') + o('M846 206v-28h40v28z', '#ffd86a') + o('M840 178l26 -24l26 24z', '#8c2f22') + '</g>',
    light: (c, x, y, base) => (base === 0xffd86a || base === 0xf3c33c || base === 0xfff2c4 || base === 0x1c2a64 || base === 0x6c7cb0 ? c : mul(c, 0.52, 0.58, 0.86)),
  },
  bell: { // rain over a town that sank
    leaf: ['#5a7484', '#3c6458', '#4c7c60', '#7c9c64'], sand: ['#b4ac94', '#948c7c', '#b4ac94'], cloud: '#5c6c84',
    sky: [0x3c4c68, 0x4c5e7a, 0x5e728c, 0x74889c, 0x8c9eac, 0xa8b6bc], sea: [0x9cb8bc, 0x6c94a4, 0x4c7890, 0x3c647c, 0x30526a, 0x284458],
    top: '', sunk: o('M660 604V530L684 500L708 530V604z', '#7c8c94') + o('M668 604v-54q16 -20 32 0v54z', '#28384c') + o('M674 582q0 -24 10 -26q10 2 10 26z', '#e0a83c') + o('M680 500v-22h8v22z', '#e0a83c', 1.4),
    light: (c) => mul(c, 0.86, 0.92, 0.98), air: (c, x, y) => ((x * 3 + y) % 37 < 1 && hash((x * 3 + y) / 37 | 0, y >> 3) < 0.34 ? mix(c, 0xe0f0f8, 0.45) : c),
  },
};
const swaps = (w) => [[FAR, 0], [DARK, 1], [MID, 2], [LIGHT, 3]].flatMap(([list, i]) => (w.leaf ? list.map((c) => [c, w.leaf[i]]) : [])).concat(w.sand ? SAND.map((c, i) => [c, w.sand[i]]) : []);
for (const w of Object.values(WORLDS)) { if (w.leaf) addStuff('leaf', w.leaf); if (w.sand) addStuff('sand', w.sand); }
export function recolour(svg, id) {
  const m = new Map(swaps(WORLDS[id]));
  return m.size ? svg.replace(/#[0-9a-f]{6}/g, (c) => m.get(c) || c) : svg;
}

const SIXTEEN = [0x0d0b1a, 0x1f2a6b, 0x2f63d0, 0x5fd0f0, 0xf6f3ea, 0x8b93a6, 0x474c66, 0x7a3f28, 0xf0852e, 0xffd84a, 0xd63a3a, 0xf59ab0, 0x1f7a45, 0x4fc04a, 0xb4ec5a, 0xf2c48a];
const nearest = new Map();
export function sixteen(c) {
  let best = nearest.get(c);
  if (best == null) {
    let d = 1e9;
    for (const q of SIXTEEN) { const r = (c >> 16) - (q >> 16), g = ((c >> 8) & 255) - ((q >> 8) & 255), b = (c & 255) - (q & 255), e = 3 * r * r + 5 * g * g + 2 * b * b; if (e < d) { d = e; best = q; } }
    nearest.set(c, best);
  }
  return best;
}
