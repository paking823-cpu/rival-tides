import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';

const PORT = 18822, URL_ = `http://localhost:${PORT}`;
const child = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT, YEAR_MS: '4000' } });
await new Promise((ok, no) => { child.stdout.once('data', ok); child.once('exit', () => no(new Error('server did not start'))); });
test.after(() => child.kill());

class Player {
  constructor() { this.got = {}; this.ws = new WebSocket(`ws://localhost:${PORT}/ws`); this.ws.onmessage = (e) => { const m = JSON.parse(e.data); this.got[m.k] = m; }; }
  async until(fn, what) { for (let i = 0; i < 100; i++) { const v = fn(this.got); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error(`Timed out: ${what}`); }
  open() { return new Promise((r) => { this.ws.onopen = r; }); }
  send(m) { this.ws.send(JSON.stringify(m)); }
}
test('eight players share one game, trade, chat and come back after a drop', async () => {
  const ps = Array.from({ length: 9 }, () => new Player());
  await Promise.all(ps.map((p) => p.open()));
  const [host, ...rest] = ps, ninth = rest.pop();
  host.send({ a: 'create', name: 'Host', minutes: 10, bots: 0 });
  const { code } = await host.until((g) => g.seat, 'seat');
  rest.forEach((p, i) => p.send({ a: 'join', code: code.toLowerCase(), name: `P${i}` }));
  await host.until((g) => g.state?.players.length === 8, 'eight players');
  ninth.send({ a: 'join', code, name: 'Late' });
  await ninth.until((g) => g.err, 'refusal');
  rest[0].send({ a: 'start' });
  await rest[0].until((g) => g.err, 'only the host starts');
  host.send({ a: 'start' });
  await Promise.all([host, ...rest].map((p) => p.until((g) => g.state?.phase === 'play', 'start')));
  host.send({ a: 'buy', g: 'salt', n: 10 });
  await host.until((g) => g.state.my.cargo.salt === 10, 'cargo');
  rest[1].send({ a: 'chat', text: 'ahoy <b>' });
  await rest[5].until((g) => g.state.chat.some((c) => c.text === 'ahoy <b>'), 'chat');
  // Orders inside a game must reach the game, not the lobby.
  rest[3].got.err = null; rest[3].send({ a: 'sail', to: rest[3].got.state.my.port === 'moss' ? 'gull' : 'moss' });
  await rest[3].until((g) => !g.state.my.port, 'at sea');
  rest[3].send({ a: 'aid', id: 1, side: 0 });
  assert.match((await rest[3].until((g) => g.err, 'aid reaches the game')).m, /battle is over/);
  const old = rest[2].got.seat; rest[2].ws.close();
  await host.until((g) => g.state.players.some((p) => !p.on), 'offline mark');
  const again = new Player(); await again.open(); again.send({ a: 'rejoin', code, token: old.token });
  await again.until((g) => g.state?.me === old.id, 'same seat');
  for (const p of [...ps, again]) p.ws.close();
});
test('junk data and foreign pages do not harm the server', async () => {
  const raw = (origin, bytes) => new Promise((done) => {
    const s = connect(PORT, 'localhost', () => s.write(`GET /ws HTTP/1.1\r\nHost: localhost:${PORT}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nOrigin: ${origin}\r\n\r\n`));
    let text = ''; s.on('data', (d) => { text += d; if (bytes) s.write(bytes); }); s.on('error', () => {}); s.on('close', () => done(text));
    setTimeout(() => s.destroy(), 800);
  });
  const [foreign, own] = await Promise.all([raw('http://evil.example'), raw(URL_, Buffer.from([0x81, 0xff, 255, 255, 255, 255, 1, 2, 3, 4, 5, 6]))]);
  assert.equal(foreign, ''); assert.match(own, /101/);
  const p = new Player(); await p.open();
  for (const m of [[], 5, null, { a: '__proto__' }, { a: 'join', code: { x: 1 } }, { a: 'buy' }]) p.send(m);
  p.ws.send('{not json');
  for (const path of ['/../server.js', '/%2e%2e/server.js', '/server.js']) assert.equal((await fetch(URL_ + path)).status, 404);
  assert.equal((await fetch(URL_ + '/')).status, 200);
  p.ws.close();
});

test('leave and come back, then an old link after the game ends', async () => {
  const [a, b] = [new Player(), new Player()]; await Promise.all([a.open(), b.open()]);
  a.send({ a: 'create', name: 'Ann', minutes: 10, bots: 2, level: 'easy' }); const { code } = await a.until((g) => g.seat, 'seat');
  b.send({ a: 'join', code, name: 'Bo' }); const seat = await b.until((g) => g.seat, 'seat'); await a.until((g) => g.state?.players.length === 4, 'four'); assert.equal(a.got.state.level, 'easy');
  a.send({ a: 'start' }); await b.until((g) => g.state?.phase === 'play', 'start');
  a.send({ a: 'again' }); await a.until((g) => g.err, 'no rematch while running');
  b.send({ a: 'quit' }); assert.equal((await b.until((g) => g.gone, 'gone')).back, true); b.got.state = null;
  b.send({ a: 'rejoin', code, token: seat.token }); await b.until((g) => g.state?.me === seat.id && !g.state.players.find((p) => p.id === seat.id).bot, 'same captain');
  a.ws.close(); b.ws.close();
});

test('play again: the same crew, settings and host meet in a new game', async () => {
  const [a, b, c] = [new Player(), new Player(), new Player()]; await Promise.all([a.open(), b.open(), c.open()]);
  a.send({ a: 'create', name: 'Ann', minutes: 10, bots: 1, level: 'hard' }); const { code } = await a.until((g) => g.seat, 'seat');
  b.send({ a: 'join', code, name: 'Bo' }); await b.until((g) => g.seat, 'seat'); a.send({ a: 'start' }); await b.until((g) => g.state?.phase === 'over', 'the short test year ends');
  b.got.seat = null; b.send({ a: 'again' }); const next = (await b.until((g) => g.seat, 'Bo moves')).code; assert.notEqual(next, code);
  await a.until((g) => g.state.again.includes('Bo'), 'Ann hears'); a.got.seat = null; a.send({ a: 'again' }); assert.equal((await a.until((g) => g.seat, 'Ann moves')).code, next);
  await b.until((g) => g.state.players.length === 3 && g.state.host === a.got.seat.id, 'Ann is host again'); assert.equal(b.got.state.level, 'hard'); assert.equal(b.got.state.phase, 'lobby');
  c.send({ a: 'join', code, name: 'Cy' }); assert.equal((await c.until((g) => g.seat, 'old link works')).code, next);
  for (const p of [a, b, c]) p.ws.close();
});
