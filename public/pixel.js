// Turns the drawings in art.js into pixel art: a small grid, hard edges, tinted outlines, light from the top left.
const rgb = (h) => { if (h.length === 4) h = '#' + [...h.slice(1)].map((c) => c + c).join(''); return parseInt(h.slice(1), 16); };
const mix = (c, d, k) => { let o = 0; for (const s of [16, 8, 0]) o |= Math.round(((c >> s) & 255) * (1 - k) + ((d >> s) & 255) * k) << s; return o; };
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const INKS = new Set(['#1b2a3a', '#22150f'].map(rgb));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// What each colour is made of, so it gets the right texture.
const STUFF = {};
for (const [kind, list] of Object.entries({
  roof: ['#a63e24', '#8c2f22', '#d2402f', '#4f9a93', '#7fa8a0'], wood: ['#7a4a2c', '#9c6b41', '#c58b45', '#c58f4a', '#8a5426', '#5b3826', '#9a6a35', '#3c2519', '#a3553f'],
  leaf: ['#2f8f5b', '#3aa84a', '#2c9440', '#46b548', '#7cc84a', '#35a044', '#5bbd48', '#3fa03a', '#46a03c', '#64b545', '#2f8a35'], sand: ['#f6dc96', '#e6c878', '#f0d890'],
})) for (const c of list) STUFF[rgb(c)] = kind;
export const addStuff = (kind, list) => { for (const c of list) STUFF[rgb(c)] = kind; };
function texture(kind, c, x, y) {
  if (kind === 'roof') return y % 3 === 2 ? mix(c, 0x2a0a18, 0.26) : (x + (Math.floor(y / 3) % 2) * 2) % 4 === 0 ? mix(c, 0x2a0a18, 0.13) : c;
  if (kind === 'wood') return hash(x >> 2, y) < 0.22 ? mix(c, 0x2a1008, 0.2) : hash((x + 9) >> 2, y + 5) < 0.14 ? mix(c, 0xffe0a0, 0.18) : c;
  if (kind === 'leaf') { const h = hash(x >> 1, y >> 1), f = hash(x, y); return h < 0.2 ? mix(c, 0xf2f27a, 0.24) : h > 0.76 ? mix(c, 0x0c3a4a, 0.24) : f < 0.05 ? mix(c, 0xffffa0, 0.4) : c; }
  if (kind === 'sand') return hash(x, y) < 0.09 ? mix(c, 0x9a6a30, 0.28) : hash(x + 40, y) < 0.07 ? 0xfff3c8 : c;
  return c;
}

// under(x, y, w, h) paints whatever the drawing leaves empty. Return -1 to keep it see-through.
export async function bake(svg, w, h, { under, plain, light, over, relief } = {}) {
  w = Math.round(w); h = Math.round(h);
  const N = 3, img = new Image(w * N, h * N);
  img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w * N}" height="${h * N}" shape-rendering="crispEdges" `));
  await img.decode();
  const big = document.createElement('canvas'); big.width = w * N; big.height = h * N;
  const bg = big.getContext('2d', { willReadFrequently: true }); bg.drawImage(img, 0, 0, w * N, h * N);
  const src = bg.getImageData(0, 0, w * N, h * N).data, grid = new Int32Array(w * h);
  // Each small pixel takes the colour that covers most of it. Outlines win early so thin lines survive.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const seen = new Map(); let ink = 0, top = -1, n = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = ((y * N + j) * w * N + x * N + i) * 4, c = src[o + 3] < 128 ? -1 : (src[o] << 16) | (src[o + 1] << 8) | src[o + 2], k = (seen.get(c) || 0) + 1;
      seen.set(c, k); if (INKS.has(c)) ink++; if (k > n) { n = k; top = c; }
    }
    grid[y * w + x] = ink >= 4 ? 0x22150f : top;
  }
  if (relief) return carve(grid, w, h);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : grid[y * w + x]), dark = (c) => INKS.has(c);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const g = out.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = at(x, y);
    if (c === -1) c = under ? under(x, y, w, h) : -1;
    else if (dark(c)) { const near = [at(x, y + 1), at(x - 1, y), at(x + 1, y), at(x, y - 1)].find((q) => q !== -1 && !dark(q)); c = near == null ? 0x2b1626 : mix(near, 0x24102c, 0.76); }
    else if (!plain) {
      const base = c, up = at(x, y - 1), down = at(x, y + 1), left = at(x - 1, y), right = at(x + 1, y);
      c = STUFF[base] ? texture(STUFF[base], c, x, y) : c;
      if (up !== base && (dark(up) || up === -1)) c = mix(c, 0xfff6d0, 0.3); else if (left !== base && dark(left)) c = mix(c, 0xfff6d0, 0.16);
      if (down !== base && (dark(down) || down === -1)) c = mix(c, 0x3a1c5a, 0.27); else if (right !== base && dark(right)) c = mix(c, 0x3a1c5a, 0.18);
    }
    if (c === -1) continue;
    if (light && at(x, y) !== -1) c = light(c, x, y, at(x, y));
    if (over) c = over(c, x, y);
    const o = (y * w + x) * 4; im.data[o] = c >> 16; im.data[o + 1] = (c >> 8) & 255; im.data[o + 2] = c & 255; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return out;
}
// Rounds every shape as if it were carved, and lights it. Outlines turn into soft shade.
function carve(grid, w, h) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : grid[y * w + x]), ink = (c) => INKS.has(c), solid = new Int32Array(w * h), lift = new Float32Array(w * h), R = 7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let c = at(x, y); if (ink(c)) for (let r = 1; r < 5 && ink(c); r++) for (const [i, j] of [[0, r], [-r, 0], [r, 0], [0, -r]]) { const q = at(x + i, y + j); if (q !== -1 && !ink(q)) { c = q; break; } } solid[y * w + x] = c; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(x, y); if (c === -1 || ink(c)) continue; let d = R; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const q = at(x + i, y + j); if (q !== c && (ink(q) || q === -1)) d = Math.min(d, Math.hypot(i, j)); } lift[y * w + x] = Math.sqrt(R * R - (R - d) ** 2); }
  const up = (x, y) => { let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (at(x + i, y + j) !== -1) { s += lift[(y + j) * w + x + i]; n++; } return n ? s / n : 0; };
  return paintGrid(w, h, (x, y) => {
    let c = at(x, y); if (c === -1) return -1; const was = ink(c); c = solid[y * w + x]; if (ink(c)) return 0x1c1210;
    const nx = up(x - 1, y) - up(x + 1, y), ny = up(x, y - 1) - up(x, y + 1), l = 1 / Math.hypot(nx, ny, 2.4), v = (-nx * -0.55 * -1 - ny * -0.62 * -1) * l + 2.4 * l * 0.56 + (hash(x, y) - 0.5) * 0.05;
    c = v > 0.56 ? mix(c, 0xfff0cc, Math.min(0.42, (v - 0.56) * 0.8)) : mix(c, 0x1a0e20, Math.min(0.62, (0.56 - v) * 0.85));
    return was ? mix(c, 0x1a0e14, 0.5) : c;
  });
}
// Paints a grid straight from a function.
export function paintGrid(w, h, f) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y); if (v === -1) continue; const o = (y * w + x) * 4; im.data[o] = v >> 16; im.data[o + 1] = (v >> 8) & 255; im.data[o + 2] = v & 255; im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0);
  return c;
}
// Steps between colours with a checked blend, as old consoles did.
export function bands(list, f, x, y) {
  const v = Math.min(list.length - 1.001, Math.max(0, f * (list.length - 1))), i = Math.floor(v);
  return v - i > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? list[i + 1] : list[i];
}
const SKY = [0x3f7fe0, 0x4f97ea, 0x67b0f0, 0x8cccf6, 0xb4e4fa, 0xdff5f0], SEA = [0x8fe6e0, 0x4cc4e4, 0x36a6dc, 0x2a88cc, 0x226cb8, 0x1d569e];
export const sky = (f, x, y, ramp = SKY) => bands(ramp, f, x, y);
export function sea(f, x, y, ramp = SEA) {
  const row = y >> 1, len = 5 + Math.floor(f * 8), s = hash(Math.floor((x + row * 7) / len), row * 3);
  if (y % 2 === 0 && s < 0.085) return ramp === SEA ? (f < 0.3 ? 0xf4fffa : 0x8fdcf2) : mix(ramp[0], f < 0.3 ? 0xffffff : ramp[2], 0.45);
  if (y % 2 === 1 && s < 0.085) return mix(bands(ramp, f, x, y), 0x123a7a, 0.25);
  return bands(ramp, f, x, y);
}
export { mix, hash };
