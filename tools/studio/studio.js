// Renders each harbour as a 3D scene on the graphics card, then turns the result into pixel art.
import { PORTS } from './shared.js';
const text = (f) => fetch(f).then((r) => r.text()), msg = document.getElementById('msg'), out = document.getElementById('out');
const lin = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2), sun = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; };
const times = (c, k) => c.map((v) => v * k);
// az: where the sun is, left to right. Below 90 it stands behind the town, above 90 behind you.
const base = { sunD: sun(-128, 38), sunC: times(lin('#fff0d2'), 1.25), skyT: lin('#2f74c8'), skyM: lin('#6fb0e6'), skyH: lin('#cfe6f0'), fogC: lin('#b4d2e4'), leafA: lin('#4f7a2c'), leafB: lin('#6f9a35'), leafC: lin('#97ad48'), sandC: lin('#ecd3a0'), rockC: lin('#9a8f80'), waterD: lin('#0f5288'), waterS: lin('#4cc4bc'), cloudC: lin('#ffffff'), cloudS: lin('#8fa8c4'), fogK: 0.0020, cloudA: 0.35, lit: 0, amb: 0.75, wave: 0.12 };
export const WORLDS = {
  gull: {},
  ember: { sunD: sun(-98, 17), sunC: times(lin('#ff9a58'), 1.9), skyT: lin('#32203c'), skyM: lin('#7c3844'), skyH: lin('#ee8448'), fogC: lin('#8c4a48'), leafA: lin('#4c4030'), leafB: lin('#645038'), leafC: lin('#84603a'), sandC: lin('#75665f'), rockC: lin('#5c4c4c'), waterD: lin('#2a2440'), waterS: lin('#6c5260'), cloudC: lin('#ff9c62'), cloudS: lin('#4a2c3c'), fogK: 0.0027, cloudA: 0.42, lit: 0.75, amb: 1.9 },
  moss: { sunD: sun(-110, 30), sunC: times(lin('#f4f2d0'), 0.8), skyT: lin('#8cb4b4'), skyM: lin('#b0cec4'), skyH: lin('#dfeadc'), fogC: lin('#cfe0d4'), leafA: lin('#3c6a40'), leafB: lin('#55824a'), leafC: lin('#8aa24c'), sandC: lin('#cfc89c'), rockC: lin('#7c8c78'), waterD: lin('#1f6460'), waterS: lin('#6cb8a0'), cloudC: lin('#f4f8ee'), cloudS: lin('#a8c0ba'), fogK: 0.0030, cloudA: 0.5, lit: 0.12, amb: 1.15, wave: 0.02 },
  coral: { sunD: sun(-100, 13), sunC: times(lin('#ffb488'), 2.0), skyT: lin('#5a58a8'), skyM: lin('#c884ac'), skyH: lin('#ffc890'), fogC: lin('#eca8a0'), leafA: lin('#4c6a48'), leafB: lin('#6c8850'), leafC: lin('#a09a54'), sandC: lin('#f6c4a4'), rockC: lin('#a07c80'), waterD: lin('#2c5c94'), waterS: lin('#6cd0c4'), cloudC: lin('#ffc4a4'), cloudS: lin('#8c6ca0'), fogK: 0.0024, cloudA: 0.4, lit: 0.45, amb: 1.5, wave: 0.02 },
  thorn: { sunD: sun(-118, 24), sunC: times(lin('#ffd89c'), 1.35), skyT: lin('#4f88b8'), skyM: lin('#9cc0d0'), skyH: lin('#f2e2bc'), fogC: lin('#dccfb4'), leafA: lin('#a04420'), leafB: lin('#cc7a24'), leafC: lin('#dca838'), sandC: lin('#dcc08c'), rockC: lin('#9a8268'), waterD: lin('#1c5474'), waterS: lin('#68a8a0'), cloudC: lin('#fff6e4'), cloudS: lin('#a0a8b4'), fogK: 0.0026, cloudA: 0.3 },
  sable: { sunD: sun(150, 58), sunC: times(lin('#fffbe8'), 1.45), skyT: lin('#0f6cc0'), skyM: lin('#4aaee4'), skyH: lin('#c4eaf0'), fogC: lin('#a4d8e4'), leafA: lin('#2f7440'), leafB: lin('#4c9444'), leafC: lin('#90b848'), sandC: lin('#58545c'), rockC: lin('#5c5860'), waterD: lin('#0a6c9c'), waterS: lin('#3cd8cc'), cloudC: lin('#ffffff'), cloudS: lin('#94b8cc'), fogK: 0.0015, cloudA: 0.22 },
  lantern: { sunD: sun(-150, 40), sunC: times(lin('#8ca8e0'), 0.34), skyT: lin('#0c1230'), skyM: lin('#1c2c5c'), skyH: lin('#3c5688'), fogC: lin('#283c68'), leafA: lin('#46683c'), leafB: lin('#5c8048'), leafC: lin('#7c9454'), sandC: lin('#c0b094'), rockC: lin('#8c8c94'), waterD: lin('#0c2044'), waterS: lin('#2c5878'), cloudC: lin('#5c70a0'), cloudS: lin('#1c2848'), fogK: 0.0027, cloudA: 0.2, lit: 1.0, amb: 0.9 },
  bell: { sunD: sun(-120, 55), sunC: times(lin('#c4d0dc'), 0.42), skyT: lin('#4c5a6c'), skyM: lin('#75848f'), skyH: lin('#a4b0b4'), fogC: lin('#8c9ca4'), leafA: lin('#3c5c44'), leafB: lin('#54744c'), leafC: lin('#7c8c54'), sandC: lin('#a89c84'), rockC: lin('#78807c'), waterD: lin('#1f3c4c'), waterS: lin('#5c8488'), cloudC: lin('#a8b4bc'), cloudS: lin('#4c5864'), fogK: 0.0034, cloudA: 0.72, lit: 0.6, amb: 1.25, wave: 0.2 },
};
const WALLS = { gull: ['#f0dca4', '#e8b8a0', '#a8c8d8'], ember: ['#d8b07c', '#c4785c', '#d8c4a0'], moss: ['#e4dcc4', '#b8a8c4', '#d8bc7c'], coral: ['#f0b4b4', '#f0e8dc', '#e49470'], thorn: ['#c4b4d0', '#e4c884', '#c47078'], sable: ['#a4c8d4', '#ece0bc', '#d89474'], lantern: ['#e8d49c', '#8cb0cc', '#d8a8ac'], bell: ['#a8c8b8', '#dcc8a0', '#8498c0'] };
export const W = 480, H = 400, NAMES = Object.keys(PORTS), TYPE = { market: 0, tavern: 1, yard: 2, bank: 3, lender: 4, store: 5, governor: 6 }, TALL = { market: 8.4, tavern: 12.6, yard: 11.6, bank: 10, lender: 17, store: 11, governor: 16.5 };
export function town(id) {
  const row = ['market', 'tavern', ...PORTS[id].has], n = row.length, step = 92 / n, gx = -46 + step * (n > 5 ? 3 : 2), wall = WALLS[id].map(lin);
  const list = row.map((k, i) => ({ k, x: -46 + step * (i + 0.5), z: 12, y: 2, w: wall[{ market: 0, tavern: 1, lender: 2, store: 1 }[k] ?? 0] }));
  list.push({ k: 'governor', x: gx, z: 53, y: 13.4, w: wall[0] });
  return { list, gx };
}
const norm = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function project(p) { // to the 1000 by 620 drawing used by the game
  const ro = [0, 21, -108], f = norm([0, 14.2 - 21, 128]), r = norm(cross([0, 1, 0], f)), u = cross(f, r), v = p.map((c, i) => c - ro[i]), z = dot(v, f);
  return [500 + (dot(v, r) / z / 0.88) * 1000, 310 - (dot(v, u) / z / 0.88) * 1000];
}
const gl = document.createElement('canvas').getContext('webgl2', { antialias: false });
export function program(src) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }'], [gl.FRAGMENT_SHADER, src]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q)); gl.attachShader(p, q); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
export async function render(p, w, h, set, passes = 9) { // the average of several slightly shifted pictures
  const c = gl.canvas; c.width = w; c.height = h; gl.viewport(0, 0, w, h); gl.useProgram(p); gl.disable(gl.BLEND);
  const u = (n) => gl.getUniformLocation(p, n), sum = new Float32Array(w * h * 4), buf = new Uint8Array(w * h * 4), k = Math.sqrt(passes);
  gl.uniform2f(u('R'), w, h); for (const [n, v] of Object.entries(set)) { const l = u(n); if (!l) continue; if (Array.isArray(v)) (v.length === 3 ? gl.uniform3fv(l, v) : gl.uniform2fv(l, v)); else if (typeof v === 'function') v(gl, l); else gl.uniform1f(l, v); }
  for (let i = 0; i < passes; i++) {
    gl.uniform2f(u('J'), ((i % k) + 0.5) / k - 0.5, (Math.floor(i / k) + 0.5) / k - 0.5); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    for (let q = 0; q < buf.length; q++) sum[q] += buf[q]; await new Promise((r) => setTimeout(r));
  }
  const o = new Float32Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w * 4; x++) o[y * w * 4 + x] = sum[(h - 1 - y) * w * 4 + x] / passes;
  return o;
}
// Crisp edges, then a small set of colours with a light checked blend.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function pixelate(src, w, h, { colours = 72, sharp = 0.75, dither = 1 } = {}) {
  const a = new Float32Array(src), px = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const at = (i, j) => src[(Math.min(h - 1, Math.max(0, y + j)) * w + Math.min(w - 1, Math.max(0, x + i))) * 4 + c], m = src[(y * w + x) * 4 + c];
    a[(y * w + x) * 4 + c] = Math.min(255, Math.max(0, m + sharp * (m - (at(1, 0) + at(-1, 0) + at(0, 1) + at(0, -1)) / 4)));
  }
  for (let i = 0; i < w * h; i++) if (a[i * 4 + 3] > 127) px.push(i);
  let boxes = [px.filter((_, i) => i % 3 === 0)];
  const wt = [0.9, 1.25, 0.7], span = (b) => { let best = [0, 0]; for (let c = 0; c < 3; c++) { let s = 0, q = 0; for (const i of b) { s += a[i * 4 + c]; q += a[i * 4 + c] ** 2; } const v = (q - (s * s) / b.length) * wt[c]; if (v > best[0]) best = [v, c]; } return best; };
  let info = boxes.map(span);
  while (boxes.length < colours) {
    let k = 0; info.forEach((v, i) => { if (v[0] ** 0.8 > info[k][0] ** 0.8) k = i; }); const b = boxes[k], c = info[k][1]; if (b.length < 2 || !info[k][0]) break;
    const m = b.reduce((s, i) => s + a[i * 4 + c], 0) / b.length, lo = b.filter((i) => a[i * 4 + c] < m), hi = b.filter((i) => a[i * 4 + c] >= m); if (!lo.length || !hi.length) { info[k] = [0, 0]; continue; } boxes[k] = lo; boxes.push(hi); info[k] = span(lo); info.push(span(hi));
  }
  const pal = boxes.map((b) => [0, 1, 2].map((c) => b.reduce((s, i) => s + a[i * 4 + c], 0) / b.length)), im = new ImageData(w, h);
  for (const i of px) {
    const t = ((BAYER[(((i / w) | 0) & 3) * 4 + ((i % w) & 3)] + 0.5) / 16 - 0.5) * 9 * dither; let d = 1e9, k = 0;
    for (let q = 0; q < pal.length; q++) { const e = (a[i * 4] + t - pal[q][0]) ** 2 * 0.9 + (a[i * 4 + 1] + t - pal[q][1]) ** 2 * 1.25 + (a[i * 4 + 2] + t - pal[q][2]) ** 2 * 0.7; if (e < d) { d = e; k = q; } }
    im.data.set([...pal[k].map(Math.round), 255], i * 4);
  }
  return im;
}
export async function save(name, im, show = 1) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').putImageData(im, 0, 0); c.style.width = im.width * show + 'px'; c.id = name; out.append(c);
  if (name) await fetch(name + '.png', { method: 'POST', body: await new Promise((r) => c.toBlob(r)) });
}
let prog;
export async function harbour(id, { keep = false, show = 1, passes = 9 } = {}) {
  prog ??= program((await text('lib.glsl')) + (await text('harbour.glsl')));
  const { list, gx } = town(id), w = { ...base, ...WORLDS[id] }, f4 = list.flatMap((b) => [b.x, b.z, TYPE[b.k], b.y]), f3 = list.flatMap((b) => b.w);
  const t = performance.now(), px = await render(prog, W, H, { ...w, gx, seed: NAMES.indexOf(id) * 1.7 + 0.4, N: (g, l) => g.uniform1i(l, list.length), world: (g, l) => g.uniform1i(l, NAMES.indexOf(id)), B: (g, l) => g.uniform4fv(l, f4), W: (g, l) => g.uniform3fv(l, f3) }, passes);
  await save(keep ? 'port.' + id : '', pixelate(px, W, H), show); msg.textContent = `${id} ${Math.round(performance.now() - t)} ms`;
}
const progs = {}, use = async (f) => (progs[f] ??= program((await text('lib.glsl')) + (await text(f + '.glsl')))), int = (v) => (g, l) => g.uniform1i(l, v);
export const TYPES = ['cutter', 'schooner', 'brig', 'galleon', 'frigate'];
export async function ship(type, dark, size, name, show = 1) {
  const w = Math.round(144 * size), h = Math.round(134 * size), px = await render(await use('ship'), w, h, { ...base, sunD: sun(-140, 42), T: int(TYPES.indexOf(type)), dark: dark ? 1 : 0, seed: 1 }, 16);
  for (let i = 0; i < px.length; i += 4) { const a = px[i + 3] / 255; if (a > 0) for (let c = 0; c < 3; c++) px[i + c] /= a; px[i + 3] = a > 0.42 ? 255 : 0; }
  await save(name, pixelate(px, w, h, { colours: 40, sharp: 0.35, dither: 0.6 }), show);
}
export async function sea(id, name, show = 1) { const w = { ...base, ...WORLDS[id] }; await save(name, pixelate(await render(await use('sea'), 640, 420, { ...w, seed: NAMES.indexOf(id) * 1.7 + 0.4, world: int(NAMES.indexOf(id)) }), 640, 420), show); }
export async function chart(name, show = 1) {
  const all = NAMES.map((id) => ({ ...base, ...WORLDS[id] })), v3 = (k) => (g, l) => g.uniform3fv(l, all.flatMap((w) => w[k]));
  await save(name, pixelate(await render(await use('chart'), 600, 372, { ...base, P: (g, l) => g.uniform4fv(l, NAMES.flatMap((id) => { const p = PORTS[id]; return [p.x, p.y, p.r, p.dock * Math.PI / 180]; })), 'la': v3('leafA'), 'lb': v3('leafB'), 'lc': v3('leafC'), 'sd_': v3('sandC') }), 600, 372, { colours: 96 }), show);
}
export async function all() { // makes every picture the game uses
  for (const id of NAMES) { await harbour(id, { keep: true, show: 0.3, passes: 16 }); await sea(id, 'sea.' + id, 0.2); }
  await chart('chart', 0.5);
  for (const t of TYPES) for (const [who, dark] of [['ship', 0], ['npc', 1]]) for (const [part, size] of [['', 0.6], ['.near', 0.75], ['.far', 0.54], ['.map', 0.36]]) await ship(t, dark, size, `${who}.${t}${part}`);
  const plan = Object.fromEntries(NAMES.map((id) => [id, town(id).list.map((b) => { const [x, y] = project([b.x, b.y, b.z - 4]), top = project([b.x, b.y + TALL[b.k], b.z]); return { kind: b.k, x: Math.round(x), y: Math.round(y), top: Math.round(y - top[1]) }; })]));
  await fetch('plan.json', { method: 'POST', body: JSON.stringify(plan) });
}
window.studio = { harbour, ship, sea, chart, all, NAMES }; const q = new URLSearchParams(location.search).get('show');
if (q) { try { if (q === 'other') { for (const t of TYPES) { await ship(t, 0, 0.75, '', 2.2); } for (const t of TYPES) await ship(t, 1, 0.54, '', 2.2); await sea('gull', '', 0.7); await sea('coral', '', 0.7); } else if (q === 'chart') await chart('', 2); else for (const id of q === 'all' ? NAMES : q.split(',')) await harbour(id, { show: q === 'all' ? 0.72 : q.includes(',') ? 1.4 : 2.6, passes: 4 }); msg.textContent += ' done'; } catch (e) { msg.textContent = 'ERROR ' + e.message; } }
