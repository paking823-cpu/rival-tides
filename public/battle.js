// Draws one sea battle on a small pixel grid, enlarges it, and turns clicks into targets.
import { SPRITES, FLAGS, TOPS, skyOf, endPixel, inLight, isReal } from './art.js';
import { sky, sea } from './pixel.js';
import { play } from './sound.js';
import { GLINT } from './looks.js';
const INK = '#2b1626';

export class Fight {
  constructor(canvas, onPick) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.fx = []; this.sinking = new Map(); this.spots = [];
    this.low = document.createElement('canvas'); this.l = this.low.getContext('2d');
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const near = this.spots.filter((s) => s.foe && s.u.state === 'up').map((s) => [Math.hypot(s.x * this.z - x, (s.y - 16) * this.z - y), s]).sort((a, b) => a[0] - b[0])[0];
      if (near && near[0] < 90) onPick(near[1].id);
    });
  }
  reset() { this.fx = []; this.sinking.clear(); this.b = null; }
  update(b) {
    if (this.b?.id !== b.id) this.reset();
    this.b = b;
    this.events(b.ev);
  }
  events(list) {
    const t = performance.now();
    for (const e of list) {
      if (e.t === 'sunk') { const u = this.b?.units.find((q) => q.id === e.u); if (u) u.state = 'sunk'; this.sinking.set(e.u, t); play('sink'); }
      else if (e.t === 'shot') { this.fx.push({ ...e, at: t + Math.random() * 120, len: 520, seed: Math.random() }); play('gun'); }
      else if (e.t === 'pot' || e.t === 'chain') { this.fx.push({ ...e, at: t, len: 600, seed: 0.5 }); play('gun'); }
    }
  }
  // Sky and sea change only with the window size, so they are painted once.
  backdrop(w, h) {
    if (this.back?.width === w && this.back.height === h && this.at === this.near) return;
    this.at = this.near;
    const own = skyOf(this.near), end = endPixel();
    const c = (this.back = document.createElement('canvas')); c.width = w; c.height = h;
    const g = c.getContext('2d'), im = g.createImageData(w, h), hz = Math.round(h * 0.4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = end(y < hz ? sky(y / hz, x, y, own.sky) : sea((y - hz) / (h - hz), x, y, own.sea)), o = (y * w + x) * 4; im.data[o] = v >> 16; im.data[o + 1] = (v >> 8) & 255; im.data[o + 2] = v & 255; im.data[o + 3] = 255; }
    g.putImageData(im, 0, 0);
  }
  layout(w, h) {
    this.spots = [];
    this.tiny = w < 230;
    for (const mine of [true, false]) {
      const list = this.b.units.filter((u) => (u.side === this.b.side) === mine), n = list.length;
      list.forEach((u, i) => this.spots.push(mine
        ? { id: u.id, u, foe: false, x: Math.round(w * (0.24 + (i % 2) * 0.2)), y: Math.round(h * (0.71 - (i >> 1) * 0.12 + (i % 2) * 0.05)) }
        : { id: u.id, u, foe: true, x: Math.round(w * (n === 1 ? 0.62 : (this.tiny ? 0.2 : 0.38) + ((this.tiny ? 0.6 : 0.46) * i) / (n - 1))), y: Math.round(h * (0.49 + (i % 2) * 0.05)) }));
    }
    this.spots.sort((a, b) => a.y - b.y);
  }
  box(c, x, y, w, h) { this.l.fillStyle = c; this.l.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  // A round shape with hard pixel edges.
  dot(c, x, y, r) { r *= this.m; x = Math.round(x); y = Math.round(y); for (let j = -Math.floor(r); j <= r; j++) { const k = Math.floor(Math.sqrt(r * r - j * j)); this.box(c, x - k, y + j, k * 2 + 1, 1); } }
  draw() {
    const { c, g, l } = this;
    if (!this.b || !c.clientWidth) return;
    const dpr = devicePixelRatio || 1, cw = c.clientWidth, ch = c.clientHeight, z = (this.z = isReal() ? Math.max(2, Math.ceil(Math.max(cw / 640, ch / 420))) : cw < 560 ? 2 : 3), w = Math.ceil(cw / z), h = Math.ceil(ch / z), t = performance.now();
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
    if (this.low.width !== w || this.low.height !== h) { this.low.width = w; this.low.height = h; }
    const photo = isReal() && SPRITES[`sea.${this.near || 'gull'}`]; this.m = isReal() && cw >= 560 ? 1.5 : 1; // m: how much finer the pixels are
    if (!photo) this.backdrop(w, h); this.layout(w, h);
    l.imageSmoothingEnabled = false; if (photo) l.drawImage(photo, -Math.round((640 - w) / 2), Math.round(h * 0.4) - 168); else l.drawImage(this.back, 0, 0);
    const cloud = skyOf(this.near).cloud || '#ffffff', shade = skyOf(this.near).cloud || '#b9d9f2';
    if (!photo) for (let i = 0; i < 3; i++) {
      const x = ((i * 0.41 * w + (this.calm ? 0 : t * 0.0018)) % (w + 110)) - 55, y = h * (0.12 + ((i * 7) % 3) * 0.06), puff = [[-20, 3, 8], [-9, -3, 11], [5, -6, 13], [18, -1, 10], [28, 3, 6]];
      for (const [a, b, r] of puff) this.dot(shade, x + a, y + b + 2, r);
      for (const [a, b, r] of puff) this.dot(cloud, x + a, y + b, r);
    }
    const hz = Math.round(h * 0.4);
    for (let i = 0; i < 26; i++) { // glints that come and go
      const f = ((i * 37) % 26) / 26, on = this.calm || Math.floor(t / 420 + i * 1.7) % 3; if (!on) continue;
      this.box(photo ? GLINT[this.near || 'gull'] : f < 0.3 ? '#e9fffb' : '#a4e4f6', (i * 73) % w, hz + 3 + (h - hz) * f ** 1.4, 3 + f * 6, 1);
    }
    for (const s of this.spots) this.ship(s, t);
    this.fx = this.fx.filter((e) => t < e.at + e.len + 1100);
    for (const e of this.fx) this.effect(e, t);
    this.gauges(w, h);
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
    g.drawImage(this.low, 0, 0, Math.round(w * z * dpr), Math.round(h * z * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.font = '20px "Rival Tides Pixel", monospace'; g.textAlign = 'center'; g.lineJoin = 'round';
    for (const s of this.spots) if (s.u.state === 'up') {
      const label = s.id === this.b.me ? 'You' : s.u.name; g.lineWidth = 5; g.strokeStyle = INK; g.fillStyle = '#fff';
      g.strokeText(label, s.x * z, (s.y + 11) * z + 18); g.fillText(label, s.x * z, (s.y + 11) * z + 18);
    }
  }
  // A cannon for each gun on the left, and my hull on a post at the right.
  gauges(w, h) {
    const me = this.b.units.find((u) => u.id === this.b.me);
    for (let i = 0; i < Math.min(30, this.b.guns); i++) {
      const x = 4 + Math.floor(i / 10) * 13, y = 5 + (i % 10) * 9;
      this.box(INK, x, y, 10, 5); this.box('#8b93a3', x + 1, y + 1, 8, 2); this.box('#5d6474', x + 1, y + 3, 8, 1); this.box(INK, x + 1, y + 4, 5, 4); this.box('#b5652b', x + 2, y + 5, 3, 2);
    }
    const x = w - 16, top = 8, len = Math.round(h * 0.6), f = Math.max(0, me.hull / me.max), n = Math.round((len - 2) * f), on = f > 0.35;
    this.box(INK, x - 3, top - 3, 14, len + 6); this.box('#f7b65c', x - 2, top - 2, 12, len + 4); this.box('#c4742c', x - 1, top - 1, 11, len + 3); this.box(INK, x, top, 8, len);
    this.box(on ? '#4fc33a' : '#e8482c', x + 1, top + 1 + (len - 2 - n), 6, n); this.box(on ? '#a4f07a' : '#ff9a70', x + 1, top + 1 + (len - 2 - n), 2, n);
  }
  ship(s, t) {
    const { l } = this, u = s.u, since = this.sinking.get(u.id), far = s.foe || this.tiny, img = SPRITES[inLight(`${u.flag == null ? 'npc' : 'ship'}.${u.ship}${far ? (this.tiny && isReal() ? '.map' : '.far') : isReal() ? '.near' : ''}`, this.near)], m = this.m;
    if (u.state === 'fled' || (u.state === 'sunk' && (!since || t - since > 1800))) return;
    const k = img.width / 144, down = u.state === 'sunk' ? Math.floor(((t - since) / 1800) * img.height * 0.9) : 0, bob = this.calm ? 0 : Math.round(Math.sin(t * 0.002 + s.id));
    const x0 = s.x - (img.width >> 1), y0 = Math.round(s.y - 118 * k) + bob + down;
    l.save();
    l.beginPath(); l.rect(x0 - 20, 0, img.width + 40, s.y + 4); l.clip(); // the waterline hides what has sunk
    if (s.foe) { l.translate(s.x * 2, 0); l.scale(-1, 1); }
    l.drawImage(img, x0, y0);
    const fx = Math.round(s.x + TOPS[u.ship][0] * k), fy = Math.round(s.y + (TOPS[u.ship][1] - 14) * k) + bob + down, fw = Math.round((far ? 9 : 12) * m), fh = Math.round((far ? 6 : 8) * m);
    this.box(INK, fx - 1, fy - 1, fw + 2, fh + 2);
    if (u.flag != null) for (const [a, b, c, d, col] of FLAGS[u.flag]) this.box(col, fx + (a * fw) / 30, fy + (b * fh) / 20, (c * fw) / 30, (d * fh) / 20);
    else { this.box('#d2402f', fx, fy, fw, fh); this.box('#fff', fx + 3, fy + 1, 3, 3); }
    l.restore();
    const hw = Math.round(img.width * 0.34);
    for (let i = -hw; i < hw; i += 4) this.box('#e9fffb', s.x + i + ((Math.floor(t / 300) + i) & 2), s.y + 4, 3, 1);
    if (u.state !== 'up') return;
    if (s.foe && this.b.target === u.id) {
      const a = Math.round(24 * m) + (Math.floor(t / 350) % 2), cy = s.y - Math.round(18 * m);
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (const [col, o] of [[INK, 1], ['#ff3b28', 0]]) { this.box(col, s.x + i * a - (i > 0 ? 7 : 0) - o, cy + j * a - 1 - o, 8 + o * 2, 2 + o * 2); this.box(col, s.x + i * a - (i > 0 ? 1 : 0) - o, cy + j * a - (j > 0 ? 7 : 0) - o, 2 + o * 2, 8 + o * 2); }
    }
    const f = u.hull / u.max;
const b = Math.round(14 * m); this.box(INK, s.x - b - 1, s.y + 7, b * 2 + 2, 5); this.box('#6a4030', s.x - b, s.y + 8, b * 2, 3); this.box(f > 0.35 ? '#5fce3c' : '#f0552f', s.x - b, s.y + 8, Math.max(1, b * 2 * f), 3);
  }
  effect(e, t) {
    const a = this.spots.find((s) => s.id === e.u), b = this.spots.find((s) => s.id === e.v), f = (t - e.at) / e.len;
    if (!a || !b || f < 0) return;
    const dir = a.foe ? -1 : 1, x0 = a.x + (e.seed - 0.5) * 22 + dir * 6, y0 = a.y - 4, miss = e.t === 'shot' && !e.d;
    const x1 = b.x + (e.seed - 0.5) * 22 + (miss ? 12 * dir : 0), y1 = b.y - (miss ? -6 : 5 + e.seed * 14), big = e.t !== 'shot';
    if (f < 0.55) { this.dot('#c9d3dd', x0 + dir * f * 9, y0 - f * 6, 2 + f * 5); this.dot('#fff', x0 + dir * f * 9 - 1, y0 - f * 6 - 1, 1 + f * 4); }
    if (f < 1) {
      const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f - Math.sin(f * Math.PI) * (big ? 40 : 10);
      this.dot(INK, x, y, big ? 3 : 1); if (e.t === 'pot') { this.dot('#f08a2c', x, y, 2); this.box('#ffe27c', x, y - 1, 1, 1); }
      if (e.t === 'chain') { this.box('#8b93a3', x + 3, y, 4, 1); this.dot(INK, x + 9, y, 2); }
      return;
    }
    if (!e.done) { e.done = true; play(miss ? 'splash' : big ? 'fire' : 'hit'); }
    const q = (t - e.at - e.len) / 1100;
    if (q >= 1) return;
    if (miss) { if (q < 0.5) { const r = 1 + Math.floor(q * 8); this.box('#fff', x1 - r, y1, 2, 1); this.box('#fff', x1 + r, y1, 2, 1); this.box('#e9fffb', x1, y1 - 4 + q * 8, 1, 4 - q * 8); } }
    else if (e.t === 'pot') {
      for (const s of this.spots) if (s.foe === b.foe && s.u.state === 'up') for (let i = 0; i < 9; i++) {
        const r = (5 - (i % 3)) * (1 - q), y = s.y - 3 - q * (9 + ((i * 37) % 16)); this.dot(q > 0.6 ? '#7a5a5a' : '#e8482c', s.x + (i - 4) * 4 * this.m, y, r); if (q < 0.7) this.dot(i % 2 ? '#ffb02e' : '#ffe27c', s.x + (i - 4) * 4 * this.m, y + 1, r * 0.55);
      }
    } else if (q < 0.6) { const r = (big ? 8 : 4) * (0.5 + q); this.dot(big ? '#4a3a4a' : '#e8482c', x1, y1, r); if (q < 0.35) this.dot('#ffe27c', x1, y1, r * 0.5); }
  }
}
