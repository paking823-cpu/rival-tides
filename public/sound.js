// All sound and music, made in the browser. No audio files.
// Every sound goes to one of three groups (effects, places, music), then through one limiter.
const rnd = (a, b) => a + Math.random() * (b - a);
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export class Engine {
  constructor(ctx) {
    this.c = ctx;
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.18;
    lim.connect(ctx.destination);
    this.master = gain(0.8, lim);
    this.fx = gain(1, this.master); this.places = gain(1, this.master);
    this.duck = gain(1, this.master); this.music = gain(1, this.duck);
    // One shared room, so everything sounds like it is in the same world.
    const room = ctx.createConvolver(), n = Math.floor(ctx.sampleRate * 1.5), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let low = 0; for (let i = 0; i < n; i++) { low += (Math.random() * 2 - 1 - low) * (0.55 - 0.4 * (i / n)); d[i] = low * (1 - i / n) ** 3.2; } }
    room.buffer = ir; room.connect(this.master); this.room = gain(0.5, room);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.strings = new Map(); this.beds = {}; this.next = {}; this.mode = 'none'; this.at = {}; this.bar = 0; this.barAt = 0;
  }

  // ---- building blocks. t is the start time in seconds, len the length, vol the level.
  out(vol, { pan = 0, wet = 0, bus = this.fx } = {}) {
    const g = this.c.createGain(), p = this.c.createStereoPanner(); g.gain.value = vol; p.pan.value = pan; g.connect(p).connect(bus);
    if (wet) { const s = this.c.createGain(); s.gain.value = wet; p.connect(s).connect(this.room); }
    return g;
  }
  fade(g, t, len, vol, rise = 0.002) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.01); }
  tone(to, t, f, len, vol, { type = 'sine', end = f, rise = 0.002, slide = len } = {}) {
    const o = this.c.createOscillator(), g = this.c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (end !== f) o.frequency.exponentialRampToValueAtTime(end, t + slide);
    this.fade(g, t, len, vol, rise); o.connect(g).connect(to); o.start(t); o.stop(t + len + 0.02); return o;
  }
  hiss(to, t, len, vol, { type = 'lowpass', f = 800, end = f, q = 0.7, rise = 0.002 } = {}) {
    const s = this.c.createBufferSource(), b = this.c.createBiquadFilter(), g = this.c.createGain();
    s.buffer = this.noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (end !== f) b.frequency.exponentialRampToValueAtTime(end, t + len);
    this.fade(g, t, len, vol, rise); s.connect(b).connect(g).connect(to); s.start(t, rnd(0, 4)); s.stop(t + len + 0.02);
  }
  // A struck thing: its overtones, and how long it rings, say what it is made of.
  struck(to, t, f, parts, ring, vol) { parts.forEach(([r, v], i) => this.tone(to, t, f * r * rnd(0.996, 1.004), ring / (1 + i * 0.6), vol * v)); }
  wood(to, t, f, vol) { this.struck(to, t, f, [[1, 1], [2.76, 0.5], [5.4, 0.25]], 0.13, vol); this.hiss(to, t, 0.012, vol * 0.7, { type: 'bandpass', f: 2600, q: 1 }); }
  metal(to, t, f, len, vol) { this.struck(to, t, f, [[1, 1], [2.32, 0.6], [4.25, 0.35], [6.63, 0.2]], len, vol); }
  bigBell(to, t, f, len, vol) { [[0.5, 0.5, 1], [1, 1, 0.8], [1.19, 0.55, 0.6], [1.5, 0.3, 0.5], [2, 0.6, 0.45], [2.66, 0.25, 0.3], [4.1, 0.15, 0.15]].forEach(([r, v, l]) => this.tone(to, t, f * r, len * l, vol * v)); this.hiss(to, t, 0.02, vol * 0.6, { type: 'bandpass', f: 3200, q: 1.5 }); }
  thump(to, t, f, end, len, vol) { this.tone(to, t, f, len, vol, { end, slide: len * 0.5 }); this.tone(to, t, f * 2.1, len * 0.5, vol * 0.35, { type: 'triangle', end: end * 2, slide: len * 0.4 }); } // the second tone is what a phone speaker can play
  drum(to, t, vol, f = 88) { this.tone(to, t, f * 1.5, 0.32, vol, { end: f, slide: 0.05 }); this.tone(to, t, f * 2.4, 0.12, vol * 0.4); this.hiss(to, t, 0.05, vol * 0.35, { f: 1500 }); }
  // A plucked string, worked out once for each note.
  pluck(to, t, midi, vol, len = 1.3) {
    let b = this.strings.get(midi);
    if (!b) {
      const sr = this.c.sampleRate, n = Math.floor(sr * 1.6), p = sr / hz(midi) - 0.5, k = Math.floor(p), fr = p - k; b = this.c.createBuffer(1, n, sr); const d = b.getChannelData(0); let low = 0;
      for (let i = 0; i < n; i++) {
        if (i <= k + 1) { low += (Math.random() * 2 - 1 - low) * 0.42; d[i] = low; }
        else { const a = d[i - k] * (1 - fr) + d[i - k - 1] * fr, z = d[i - k - 1] * (1 - fr) + d[i - k - 2 < 0 ? 0 : i - k - 2] * fr; d[i] = (a + z) * 0.4985; }
      }
      let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) d[i] /= top; this.strings.set(midi, b);
    }
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; this.fade(g, t, len, vol, 0.001); s.connect(g).connect(to); s.start(t); s.stop(t + len + 0.02);
  }
  // A small squeezebox: two reeds slightly out of tune.
  reed(to, t, midi, len, vol) {
    const f = this.c.createBiquadFilter(), g = this.c.createGain(); f.type = 'lowpass'; f.frequency.value = 1500; f.connect(g).connect(to);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.09); g.gain.setValueAtTime(vol, t + len * 0.7); g.gain.linearRampToValueAtTime(0, t + len);
    for (const cents of [-5, 6]) { const o = this.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(midi); o.detune.value = cents; o.connect(f); o.start(t); o.stop(t + len + 0.02); }
  }
  horn(to, t, midi, len, vol) {
    const f = this.c.createBiquadFilter(), g = this.c.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(2300, t + 0.07); f.frequency.linearRampToValueAtTime(1100, t + len); f.connect(g).connect(to);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.setValueAtTime(vol * 0.8, t + len * 0.7); g.gain.linearRampToValueAtTime(0, t + len);
    for (const cents of [-6, 5]) { const o = this.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(midi); o.detune.value = cents; o.connect(f); o.start(t); o.stop(t + len + 0.02); }
  }
  // Music steps back for a moment under a big sound.
  dip(t, len, to = 0.35) { const g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.03); g.setTargetAtTime(1, t + len, 0.4); }
  play(name, t = this.c.currentTime + 0.005) { SOUNDS[name]?.(this, t); }

  // ---- places. Steady sounds are always running; each place only turns them up or down.
  bed(name, make) { if (!this.beds[name]) { const g = this.c.createGain(); g.gain.value = 0; g.connect(this.places); make(g); this.beds[name] = g; } return this.beds[name]; }
  flow(to, { type = 'lowpass', f, q = 0.7, vol, pan = 0, sway = 0, every = 8 }) {
    const s = this.c.createBufferSource(), b = this.c.createBiquadFilter(), g = this.c.createGain(), p = this.c.createStereoPanner();
    s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = vol; p.pan.value = pan;
    if (sway) { const o = this.c.createOscillator(), a = this.c.createGain(), k = this.c.createGain(); o.frequency.value = 1 / every; a.gain.value = vol * sway; k.gain.value = f * sway * 0.4; o.connect(a).connect(g.gain); o.connect(k).connect(b.frequency); o.start(); }
    s.connect(b).connect(g).connect(p).connect(to); s.start(0, rnd(0, 4));
  }
  scene(at, t = this.c.currentTime) {
    if (at.key === this.at.key) return;
    this.at = at;
    const beds = {
      waves: (g) => { this.flow(g, { f: 420, vol: 0.5, pan: -0.45, sway: 0.75, every: 7.3 }); this.flow(g, { f: 520, vol: 0.42, pan: 0.45, sway: 0.8, every: 9.7 }); this.flow(g, { type: 'bandpass', f: 2600, q: 0.6, vol: 0.05, sway: 0.95, every: 9.7 }); },
      wind: (g) => { this.flow(g, { type: 'bandpass', f: 480, q: 1.1, vol: 0.5, pan: 0.3, sway: 0.6, every: 11 }); this.flow(g, { type: 'bandpass', f: 900, q: 3, vol: 0.2, pan: -0.4, sway: 0.7, every: 6.1 }); },
      rain: (g) => { this.flow(g, { type: 'highpass', f: 2400, vol: 0.12, pan: -0.3 }); this.flow(g, { type: 'bandpass', f: 1300, q: 0.5, vol: 0.2, pan: 0.3 }); this.flow(g, { f: 260, vol: 0.3 }); },
      fire: (g) => { this.flow(g, { f: 85, vol: 1.6, sway: 0.5, every: 5.3 }); this.flow(g, { f: 170, vol: 0.4, sway: 0.7, every: 3.7 }); },
    };
    const want = { waves: 0.26, wind: 0.05, ...(PLACES[at.place]?.beds || {}) };
    for (const [n, make] of Object.entries(beds)) if (want[n] || this.beds[n]) this.bed(n, make).gain.setTargetAtTime(want[n] || 0, t, 0.5);
    this.next = {}; for (const [n, gap] of Object.entries(PLACES[at.place]?.now || {})) this.next[n] = t + rnd(gap[0] * 0.3, gap[1] * 0.7);
    const m = PLACES[at.place]?.music || 'calm';
    if (m !== this.mode) { this.mode = m; this.bar = 0; this.barAt = Math.max(this.barAt, t + 0.15); }
  }
  // Call often. It plans the music and the small sounds a little way ahead.
  tick(t = this.c.currentTime) {
    for (const [n, gap] of Object.entries(PLACES[this.at.place]?.now || {})) if (t >= this.next[n]) { this.next[n] = t + rnd(...gap); SMALL[n](this, t + 0.05); }
    if (this.barAt < t - 1) this.barAt = t + 0.1; // the page was asleep
    while (this.mode !== 'none' && this.barAt < t + 0.6) { this.barAt += this.playBar(this.barAt, this.bar++); }
  }
  playBar(t, n) {
    const battle = this.mode === 'battle', last = this.at.last, e = battle ? 0.155 : last ? 0.19 : 0.215, len = e * 6, i = n % 8, [root, third] = CHORDS[battle ? 'battle' : 'calm'][i];
    const m = (vol, pan, wet) => this.out(vol, { pan, wet, bus: this.music });
    // In a harbour the tune plays twice, then rests, so it does not wear out.
    const rest = !battle && this.mode !== 'sea' ? n % 28 >= 16 : n % 24 >= 16, second = n % 16 >= 8;
    if (battle) {
      const low = m(0.34, 0, 0.15); this.drum(low, t, 1, 62); this.drum(low, t + e * 3, 0.8, 62); this.drum(low, t + e * 5, 0.5, 80); if (i % 2) { this.drum(low, t + e * 2, 0.45, 95); this.drum(low, t + e * 4, 0.5, 95); }
      const bass = m(0.3, -0.1, 0.05); [0, 2, 3, 5].forEach((s) => this.pluck(bass, t + e * s, root - 12, s % 3 ? 0.6 : 1, 0.4));
      const top = m(0.17, 0.25, 0.3); CLASH[i].forEach((p, s) => { if (p) this.pluck(top, t + e * s, p, s ? 0.75 : 1, 0.5); });
      if (n >= 8) { const h = m(0.05, -0.3, 0.4); this.horn(h, t, root + 12, len * 0.9, 1); }
      return len;
    }
    const drums = this.mode === 'sea' || last;
    if (drums) { const d = m(last ? 0.2 : 0.12, 0, 0.2); this.drum(d, t, 1, 74); this.drum(d, t + e * 3, 0.55, 92); if (last) { this.drum(d, t + e * 5, 0.5, 92); this.wood(m(0.05, 0.4, 0.2), t + e * 2, 900, 1); } }
    const ch = m(0.03, -0.25, 0.35); if (!rest || i % 2 === 0) for (const p of [root, root + third, root + 7]) this.reed(ch, t, p, rest ? len * 2 : len * 0.95, rest ? 0.6 : 1);
    if (rest) return len;
    const bass = m(0.24, -0.1, 0.1); this.pluck(bass, t, root - 12, 1); this.pluck(bass, t + e * 3, root - 5, 0.6, 0.8);
    const lead = m(0.21, 0.2, 0.4), line = (second ? TUNE_B : TUNE_A)[i];
    line.forEach((p, s) => { if (p) { const late = rnd(0, 0.008); this.pluck(lead, t + e * s + late, p, (s % 3 ? 0.72 : 1) * rnd(0.9, 1)); if (second && s === 0) this.pluck(lead, t + late, p - 12, 0.4); } });
    return len;
  }
}

// ---- the music. An own tune in D, six short beats to a bar. 0 means no new note.
const CHORDS = { calm: [[50, 3], [48, 4], [50, 3], [45, 3], [53, 4], [48, 4], [45, 3], [50, 3]], battle: [[50, 3], [50, 3], [53, 4], [48, 4], [50, 3], [50, 3], [46, 4], [45, 4]] };
const TUNE_A = [[74, 0, 77, 76, 0, 74], [72, 0, 0, 67, 0, 72], [74, 76, 77, 81, 0, 77], [76, 0, 0, 72, 0, 0], [77, 0, 81, 79, 0, 77], [76, 0, 79, 76, 72, 0], [69, 0, 72, 76, 0, 72], [74, 0, 0, 0, 0, 0]];
const TUNE_B = [[81, 0, 81, 79, 77, 76], [79, 0, 76, 72, 0, 0], [77, 0, 74, 77, 79, 81], [76, 0, 0, 0, 72, 74], [77, 0, 72, 77, 0, 81], [79, 77, 76, 72, 0, 76], [72, 0, 76, 69, 0, 72], [74, 0, 69, 74, 0, 0]];
const CLASH = [[62, 0, 65, 69, 0, 65], [62, 0, 65, 70, 69, 65], [65, 0, 69, 72, 0, 69], [64, 0, 67, 72, 70, 67], [74, 0, 69, 65, 0, 69], [62, 65, 69, 74, 0, 76], [77, 0, 74, 70, 0, 65], [73, 0, 69, 64, 0, 61]];

// ---- the places: steady sounds, small sounds with the seconds between them, and which music
const PLACES = {
  home: { beds: { waves: 0.2, wind: 0.04 }, now: { gull: [9, 22] }, music: 'calm' },
  gull: { now: { gull: [4, 11], creak: [9, 20] }, music: 'calm' },
  ember: { beds: { waves: 0.17, wind: 0.04, fire: 0.3 }, now: { anvil: [9, 18], creak: [12, 25] }, music: 'calm' },
  moss: { beds: { waves: 0.2, wind: 0.07 }, now: { drip: [2, 6], bird: [6, 13] }, music: 'calm' },
  coral: { beds: { waves: 0.3, wind: 0.03 }, now: { bird: [8, 17], chime: [6, 15] }, music: 'calm' },
  thorn: { beds: { waves: 0.15, wind: 0.2 }, now: { creak: [7, 15], bird: [12, 24] }, music: 'calm' },
  sable: { beds: { waves: 0.32, wind: 0.05 }, now: { gull: [9, 20] }, music: 'calm' },
  lantern: { beds: { waves: 0.2, wind: 0.05 }, now: { cricket: [0.9, 2.2], buoy: [14, 28] }, music: 'calm' },
  bell: { beds: { waves: 0.2, wind: 0.07, rain: 0.27 }, now: { drowned: [11, 21], drip: [1.5, 4] }, music: 'calm' },
  sea: { beds: { waves: 0.3, wind: 0.16 }, now: { creak: [5, 12], gull: [16, 34] }, music: 'sea' },
  battle: { beds: { waves: 0.25, wind: 0.12, fire: 0.08 }, now: { creak: [4, 9] }, music: 'battle' },
  won: { beds: { waves: 0.2, wind: 0.03 }, now: { rocket: [1.5, 4] }, music: 'none' },
  lost: { beds: { waves: 0.25, wind: 0.1, rain: 0.25 }, now: { creak: [5, 9], drowned: [9, 14] }, music: 'none' },
};
const side = () => rnd(-0.8, 0.8);
const SMALL = {
  gull: (s, t) => { const o = s.out(0.022, { pan: side(), wet: 0.7 }), f = rnd(950, 1250), n = 2 + Math.floor(rnd(0, 3)); for (let i = 0; i < n; i++) { const a = t + i * rnd(0.26, 0.32); s.tone(o, a, f * 1.15, 0.24, 1, { type: 'sawtooth', end: f * 0.72, rise: 0.04 }); s.tone(o, a, f * 2.3, 0.2, 0.3, { end: f * 1.5, rise: 0.04 }); } },
  creak: (s, t) => { const o = s.out(0.05, { pan: side(), wet: 0.3 }), f = rnd(150, 230), n = 9 + Math.floor(rnd(0, 8)); let a = t; for (let i = 0; i < n; i++) { s.struck(o, a, f * (1 + i * 0.012), [[1, 1], [2.3, 0.6], [3.9, 0.4]], 0.05, rnd(0.4, 1)); a += rnd(0.028, 0.06); } },
  anvil: (s, t) => { const o = s.out(0.022, { pan: 0.5, wet: 0.6 }); for (let i = 0; i < 3; i++) s.metal(o, t + i * 0.46, 1180, 0.5, i ? 0.7 : 1); },
  bird: (s, t) => { const o = s.out(0.018, { pan: side(), wet: 0.6 }), f = rnd(2100, 2900); for (let i = 0; i < 4; i++) s.tone(o, t + i * 0.13, f * (i % 2 ? 1.2 : 1), 0.09, 1, { end: f * (i % 2 ? 1 : 1.3), rise: 0.015 }); },
  drip: (s, t) => { const o = s.out(0.035, { pan: side(), wet: 0.8 }), f = rnd(700, 1300); s.tone(o, t, f, 0.09, 1, { end: f * 1.7 }); },
  chime: (s, t) => { const o = s.out(0.016, { pan: side(), wet: 0.8 }); [86, 89, 93, 98].forEach((p, i) => { if (Math.random() < 0.7) s.metal(o, t + i * rnd(0.09, 0.2), hz(p), 1.2, 1); }); },
  cricket: (s, t) => { const o = s.out(0.009, { pan: side(), wet: 0.2 }); for (let i = 0; i < 7; i++) s.tone(o, t + i * 0.042, 4300, 0.03, 1, { rise: 0.006 }); },
  buoy: (s, t) => { const o = s.out(0.03, { pan: -0.6, wet: 0.7 }); s.bigBell(o, t, 620, 1.8, 0.6); s.bigBell(o, t + 0.9, 612, 1.8, 0.4); },
  drowned: (s, t) => s.bigBell(s.out(0.06, { pan: 0.3, wet: 1 }), t, 196, 4.5, 0.7),
  rocket: (s, t) => { const o = s.out(0.1, { pan: side(), wet: 0.9 }); s.tone(o, t, 500, 0.6, 0.12, { end: 1700, rise: 0.1 }); s.thump(o, t + 0.75, 130, 50, 0.5, 1); s.hiss(o, t + 0.75, 0.5, 0.8, { f: 2600, end: 400 }); for (let i = 0; i < 16; i++) s.hiss(o, t + 1 + rnd(0, 0.9), 0.02, rnd(0.1, 0.35), { type: 'bandpass', f: rnd(2500, 6000), q: 2 }); },
};

// ---- the effects. A big hit is built in layers: a crack, a body, weight, then debris and space.
const SOUNDS = {
  tap: (s, t) => s.wood(s.out(0.18), t, rnd(400, 440), 0.7),
  coin: (s, t) => { const o = s.out(0.1, { wet: 0.25 }); for (let i = 0; i < 5; i++) s.metal(o, t + i * rnd(0.045, 0.075), rnd(1900, 2700), 0.28, rnd(0.6, 1)); s.metal(o, t + 0.34, 2637, 0.6, 0.8); },
  pay: (s, t) => { const o = s.out(0.12, { wet: 0.15 }); s.hiss(o, t, 0.09, 0.8, { type: 'bandpass', f: 700, q: 0.8, rise: 0.02 }); for (let i = 0; i < 3; i++) s.metal(o, t + 0.05 + i * 0.06, rnd(1300, 1700), 0.16, 0.6); s.wood(o, t + 0.24, 230, 1); },
  gun: (s, t) => {
    const k = rnd(0.88, 1.12), o = s.out(0.36 * rnd(0.85, 1), { pan: rnd(-0.35, 0.35), wet: 0.45 });
    s.hiss(o, t, 0.03, 0.9, { type: 'highpass', f: 1600 }); s.hiss(o, t, 0.32, 1.3, { f: 2200 * k, end: 160 }); s.thump(o, t, 150 * k, 42 * k, 0.45, 1.1); s.hiss(o, t + 0.05, 0.8, 0.28, { f: 320, end: 90, rise: 0.05 });
  },
  hit: (s, t) => { const o = s.out(0.3, { pan: rnd(-0.5, 0.5), wet: 0.3 }), f = rnd(165, 215); s.wood(o, t, f, 1); s.wood(o, t + 0.018, f * 1.7, 0.7); s.hiss(o, t, 0.14, 1, { type: 'bandpass', f: 1100, end: 400, q: 0.7 }); s.thump(o, t, 120, 60, 0.18, 0.7); for (let i = 0; i < 6; i++) s.wood(o, t + rnd(0.06, 0.4), rnd(500, 1400), rnd(0.08, 0.25)); },
  splash: (s, t) => { const o = s.out(0.4, { pan: rnd(-0.6, 0.6), wet: 0.3 }); s.hiss(o, t, 0.09, 0.8, { f: 700, end: 250 }); s.hiss(o, t + 0.03, 0.6, 0.55, { type: 'bandpass', f: 1500, end: 3600, q: 0.6, rise: 0.09 }); for (let i = 0; i < 5; i++) { const f = rnd(500, 1100); s.tone(o, t + rnd(0.15, 0.5), f, 0.06, 0.18, { end: f * 1.6 }); } },
  fire: (s, t) => { s.dip(t, 0.5, 0.5); const o = s.out(0.4, { wet: 0.6 }); s.hiss(o, t, 0.04, 1, { type: 'highpass', f: 1200 }); s.hiss(o, t, 0.7, 1.3, { f: 3000, end: 120 }); s.thump(o, t, 120, 34, 0.8, 1.1); s.hiss(o, t + 0.1, 1.3, 0.5, { f: 900, end: 200, rise: 0.2 }); for (let i = 0; i < 18; i++) s.hiss(o, t + rnd(0.15, 1.3), 0.015, rnd(0.1, 0.4), { type: 'bandpass', f: rnd(900, 3600), q: 3 }); },
  sink: (s, t) => { SOUNDS.fire(s, t); SMALL.creak(s, t + 0.5); const o = s.out(0.22, { wet: 0.5 }); s.tone(o, t + 0.45, 170, 1.2, 0.35, { type: 'triangle', end: 62, rise: 0.25 }); s.hiss(o, t + 0.9, 1.4, 0.8, { f: 500, end: 1400, rise: 0.4 }); for (let i = 0; i < 16; i++) { const f = rnd(180, 520); s.tone(o, t + 1 + rnd(0, 1.5), f, 0.1, 0.3, { end: f * 1.7 }); } },
  bell: (s, t) => { s.dip(t, 0.5, 0.6); const o = s.out(0.13, { wet: 0.5 }); s.bigBell(o, t, 587, 1.7, 0.8); s.bigBell(o, t + 0.27, 587, 2, 1); },
  gong: (s, t) => { s.dip(t, 2.5); const o = s.out(0.24, { wet: 0.8 }); [0, 1.05, 2.1].forEach((a) => s.bigBell(o, t + a, 220, 3.4, 0.9)); },
  sails: (s, t) => { const o = s.out(0.36, { wet: 0.25 }); s.hiss(o, t, 0.7, 0.8, { type: 'bandpass', f: 350, end: 1100, q: 0.8, rise: 0.35 }); [0.5, 0.62, 0.71].forEach((a, i) => s.hiss(o, t + a, 0.1, 1 - i * 0.25, { f: 1400, end: 300 })); s.wood(o, t + 0.1, 300, 0.4); s.wood(o, t + 0.27, 340, 0.4); },
  alarm: (s, t) => { s.dip(t, 1.2); const o = s.out(0.4, { wet: 0.5 }); for (let i = 0; i < 9; i++) s.drum(o, t + i * 0.075, 0.25 + i * 0.05, 80); s.drum(o, t + 0.72, 1.1, 58); const h = s.out(0.1, { wet: 0.6 }); s.horn(h, t + 0.12, 50, 0.55, 0.8); s.horn(h, t + 0.72, 57, 1, 1); s.horn(h, t + 0.72, 50, 1, 0.8); },
  caught: (s, t) => { const o = s.out(0.12, { wet: 0.4 }); s.horn(o, t, 57, 0.28, 1); s.horn(o, t + 0.3, 51, 0.7, 1); s.drum(s.out(0.3), t + 0.3, 1, 60); },
  board: (s, t) => { const o = s.out(0.2, { wet: 0.3 }); for (let i = 0; i < 5; i++) { s.metal(o, t + i * 0.14 + rnd(0, 0.04), rnd(1500, 2400), 0.22, 0.5); s.hiss(o, t + i * 0.14, 0.03, 0.4, { type: 'highpass', f: 3500 }); } s.wood(o, t + 0.05, 140, 1.2); s.wood(o, t + 0.75, 120, 1.2); SOUNDS.coin(s, t + 0.9); },
  order: (s, t) => { SOUNDS.coin(s, t); const o = s.out(0.16, { wet: 0.4 }); [74, 78, 81, 86].forEach((p, i) => s.pluck(o, t + 0.1 + i * 0.09, p, 1)); },
  chat: (s, t) => { const o = s.out(0.09, { wet: 0.2 }); s.wood(o, t, 520, 1); s.wood(o, t + 0.11, 690, 1); },
  win: (s, t) => { s.dip(t, 1.6); const o = s.out(0.12, { wet: 0.5 }); [[62, 0, 0.16], [66, 0.16, 0.16], [69, 0.32, 0.16], [74, 0.48, 0.9]].forEach(([p, a, l]) => { s.horn(o, t + a, p, l + 0.05, 1); s.horn(o, t + a, p - 12, l + 0.05, 0.5); }); s.horn(o, t + 0.48, 69, 0.9, 0.6); s.drum(s.out(0.3, { wet: 0.3 }), t + 0.48, 1, 70); },
  lose: (s, t) => { s.dip(t, 2); const o = s.out(0.1, { wet: 0.6 }); [[57, 0, 0.4], [53, 0.4, 0.4], [50, 0.8, 1.3]].forEach(([p, a, l]) => { s.horn(o, t + a, p, l, 1); s.horn(o, t + a, p - 12, l, 0.7); }); s.drum(s.out(0.35, { wet: 0.4 }), t + 0.8, 1, 52); },
  victory: (s, t) => {
    const o = s.out(0.1, { wet: 0.5 }), d = s.out(0.3, { wet: 0.4 }), k = 0.2;
    [[69, 0, 1], [69, 1, 1], [69, 2, 1], [74, 3, 3], [78, 6, 2], [76, 8, 1], [78, 9, 1], [81, 10, 4], [79, 14, 1], [78, 15, 1], [76, 16, 2], [81, 18, 2], [86, 20, 7]].forEach(([p, a, l]) => { s.horn(o, t + a * k, p, l * k + 0.04, 1); s.horn(o, t + a * k, p - 12, l * k + 0.04, 0.45); });
    [[50, 3, 6], [57, 10, 4], [55, 14, 4], [57, 18, 2], [50, 20, 7]].forEach(([p, a, l]) => [0, 4, 7].forEach((x) => s.horn(o, t + a * k, p + x, l * k, 0.35)));
    [3, 6, 10, 12, 14, 16, 18, 19, 20, 23].forEach((a) => s.drum(d, t + a * k, a === 20 || a === 3 ? 1.1 : 0.7, 66)); s.bigBell(s.out(0.1, { wet: 0.6 }), t + 20 * k, 587, 3, 1);
  },
  defeat: (s, t) => { const o = s.out(0.09, { wet: 0.8 }); [[62, 0, 0.7], [60, 0.7, 0.7], [58, 1.4, 0.7], [57, 2.1, 1.1], [53, 3.2, 0.6], [52, 3.8, 0.6], [50, 4.4, 2.2]].forEach(([p, a, l]) => { s.reed(o, t + a, p + 12, l + 0.15, 0.7); s.horn(o, t + a, p - 12, l + 0.1, 0.5); }); s.bigBell(s.out(0.13, { wet: 0.9 }), t + 4.4, 147, 4, 1); SMALL.creak(s, t + 2.4); },
};
export const NAMES = Object.keys(SOUNDS);

// ---- the game's own copy, started by the first click, tap or key, as browsers require
let eng, want = { key: 'home', place: 'home' }, level = { on: 'all', off: 'off', effects: 'effects' }[localStorage.getItem('rt.sound')] || 'all';
export const soundLevel = () => level;
const apply = () => { if (!eng) return; const t = eng.c.currentTime; eng.master.gain.setTargetAtTime(level === 'off' ? 0 : 0.8, t, 0.04); eng.music.gain.setTargetAtTime(level === 'all' ? 1 : 0, t, 0.15); };
// The button goes round: everything, no music, silent.
export const toggleSound = () => { level = { all: 'effects', effects: 'off', off: 'all' }[level]; localStorage.setItem('rt.sound', level === 'all' ? 'on' : level); wake(); apply(); };
function wake() {
  if (level === 'off' && !eng) return;
  if (!eng) { eng = new Engine(new AudioContext()); eng.scene(want); apply(); setInterval(() => { if (!document.hidden && level !== 'off' && eng.c.state === 'running') eng.tick(); }, 120); }
  if (eng.c.state !== 'running' && !document.hidden) eng.c.resume().catch(() => {});
}
if (typeof document !== 'undefined') {
  for (const e of ['pointerup', 'touchend', 'keydown', 'click']) document.addEventListener(e, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!eng) return; if (document.hidden) eng.c.suspend().catch(() => {}); else if (level !== 'off') eng.c.resume().catch(() => {}); });
}
export function setScene(place, last = false) { const key = place + (last ? '!' : ''); if (want.key === key) return; want = { key, place, last }; eng?.scene(want); }
const lastAt = {};
export function play(name) {
  if (!eng || level === 'off' || document.hidden || eng.c.state !== 'running') return;
  const now = performance.now(); if (now - (lastAt[name] || 0) < 70) return;
  lastAt[name] = now; eng.play(name);
}
export const engine = () => eng; // for the tests
