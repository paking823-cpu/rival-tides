// Short sounds made in the browser. No audio files.
let ctx, on = localStorage.getItem('rt.sound') !== 'off';
export const soundOn = () => on;
export const toggleSound = () => { on = !on; localStorage.setItem('rt.sound', on ? 'on' : 'off'); };
const tone = (f, len, type = 'sine', vol = 0.08, to = f, wait = 0) => {
  const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
};
const boom = (len, vol, cut) => {
  const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = vol;
  s.connect(f).connect(g).connect(ctx.destination); s.start();
};
const S = {
  coin: () => { tone(1100, 0.12, 'triangle', 0.07); tone(1650, 0.2, 'triangle', 0.06, 1650, 0.06); },
  gun: () => boom(0.35, 0.22, 500), hit: () => boom(0.2, 0.15, 1400), fire: () => boom(0.9, 0.3, 900),
  bell: () => { tone(740, 1.1, 'sine', 0.09); tone(1480, 0.7, 'sine', 0.03); },
  lose: () => tone(220, 0.9, 'triangle', 0.1, 70),
  win: () => [523, 659, 784].forEach((f, i) => tone(f, 0.35, 'triangle', 0.08, f, i * 0.12)),
};
let last = {};
export function play(name) {
  if (!on || !navigator.userActivation?.hasBeenActive) return;
  const now = performance.now();
  if (now - (last[name] || 0) < 70) return;
  last[name] = now;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  S[name]?.();
}
