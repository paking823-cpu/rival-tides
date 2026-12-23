import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, cleanName } from '../src/game.js';
import { PORTS, SHIPS, GOODS, dockOf, route, buyCost, sellGain, maxBuy, cargoUsed, isFace, CREW, FACE, PARTS, countOf, steer } from '../public/shared.js';
import { drawFace } from '../public/faces.js';

const rng = (s = 1) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const game = (names = ['Ann', 'Bo'], seed = 1) => {
  const r = new Room('TEST', { minutes: 10 }, 0, rng(seed)), ps = names.map((n) => r.join(n));
  r.act(ps[0], { a: 'start' }, 0);
  return [r, ...ps];
};
const run = (r, ms) => { for (let t = r.now + 100, e = r.now + ms; t <= e; t += 100) r.tick(t); };
const atSea = (r, p, x, y, to = 'bell') => { p.port = null; p.voyage = { to, pts: [{ x, y }, { x: x + 1, y }], start: r.now, dur: 1e9, enc: 0, storm: 0 }; p.safe = 0; };

test('buying then selling back never makes money', () => {
  for (const price of [20, 500, 6000]) for (const n of [1, 50, 460]) {
    const cost = buyCost(price, n);
    assert.ok(sellGain(price * Math.exp(0.0008 * n), n) < cost);
    assert.ok(buyCost(price, maxBuy(price, cost, 1e6)) <= cost);
  }
});
test('no route crosses an island', () => {
  for (const a in PORTS) for (const b in PORTS) if (a !== b) {
    const pts = route(dockOf(a), dockOf(b));
    for (let i = 1; i < pts.length; i++) for (let k = 0; k <= 50; k++) {
      const x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k / 50, y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k / 50;
      for (const p of Object.values(PORTS)) assert.ok(Math.hypot(p.x - x, p.y - y) > p.r, `${a} to ${b} hits ${p.name}`);
      assert.ok(x > 0 && y > 0 && x < 1000 && y < 620, `${a} to ${b} leaves the map`);
    }
  }
});
test('trade changes gold, cargo and the shared price', () => {
  const [r, a, b] = game();
  a.port = b.port = 'gull';
  const before = r.price('gull', 'salt');
  assert.equal(r.act(a, { a: 'buy', g: 'salt', n: 40 }), undefined);
  assert.equal(a.cargo.salt, 40);
  assert.ok(a.cash < 3000 && r.view(b, 0).market.salt >= before);
  assert.ok(r.press.gull.salt > 0);
  r.act(a, { a: 'sell', g: 'salt', n: 40 });
  assert.ok(a.cash < 3000 && !a.cargo.salt);
});
test('bad requests are refused and change nothing', () => {
  const [r, a] = game();
  const snap = () => JSON.stringify([a.cash, a.bank, a.debt, a.cargo, a.ship, a.guns, a.port]);
  const s = snap();
  for (const v of [-5, 0, 1.5, NaN, Infinity, '10', null, {}, [], 1e300]) for (const act of ['buy', 'sell', 'deposit', 'withdraw', 'borrow', 'repay', 'gift', 'bounty', 'arm', 'stow', 'fetch'])
    assert.ok(r.act(a, { a: act, g: 'salt', n: v, k: 'gun', id: 2 }), `${act} ${v}`);
  for (const g of ['__proto__', 'constructor', 'toString', null, 7]) {
    assert.ok(r.act(a, { a: 'buy', g, n: 1 })); assert.ok(r.act(a, { a: 'ship', s: g })); assert.ok(r.act(a, { a: 'sail', to: g })); assert.ok(r.act(a, { a: g }));
  }
  assert.ok(r.act(a, { a: 'target', id: 1 })); assert.ok(r.act(a, { a: 'flee' })); assert.ok(r.act(a, { a: 'attack', id: 2 }));
  assert.equal(snap(), s);
});
test('sailing arrives, storms and pirates aside', () => {
  const [r, a] = game();
  a.port = 'gull'; r.act(a, { a: 'sail', to: 'moss' });
  assert.equal(a.port, null);
  assert.ok(r.act(a, { a: 'buy', g: 'salt', n: 1 }));
  run(r, 40000);
  assert.equal(a.port, 'moss');
});
test('a task must be asked for before it can be fulfilled', () => {
  const [r, a, b] = game(); a.cargo = { salt: 50, timber: 50 };
  assert.equal(r.view(a, r.now).my.task, null); assert.match(r.act(a, { a: 'deliver', id: 1 }), /Ask a governor/);
  a.cargo = {}; assert.equal(r.act(a, { a: 'task' }), undefined); const c = a.task;
  assert.notEqual(c.to, a.port); assert.match(r.act(a, { a: 'task' }), /Finish the task/); assert.match(r.act(a, { a: 'deliver', id: c.id }), /Wrong port/);
  assert.equal(b.task, null); a.port = b.port = c.to; a.cargo = { [c.g]: c.n }; b.cargo = { [c.g]: c.n }; a.local = b.local = null; const cash = a.cash;
  assert.match(r.act(b, { a: 'deliver', id: c.id }), /Ask a governor/, 'nobody else can fulfil it');
  assert.equal(r.act(a, { a: 'deliver', id: c.id }), undefined); assert.equal(a.cash, cash + c.pay); assert.equal(a.task, null); assert.equal(a.orders, 1);
  assert.equal(r.act(a, { a: 'task' }), undefined, 'the next one can be asked for at once');
});
test('a task can be given up or run out, and giving up means a short wait', () => {
  const [r, a] = game(); r.act(a, { a: 'task' }); assert.equal(r.act(a, { a: 'giveup' }), undefined); assert.match(r.act(a, { a: 'task' }), /Wait/);
  r.tick(r.now + 31000); assert.equal(r.act(a, { a: 'task' }), undefined); const kept = a.task; assert.ok(!('ends' in kept)); for (let i = 1; i < 200 && r.phase === 'play'; i++) r.tick(Math.min(r.end - 1, r.now + 5000)); assert.equal(a.task, kept, 'a task never runs out');
});
test('captain against captain: loser pays, bank is safe, bounty is paid', () => {
  const [r, a, b, c] = game(['Ann', 'Bo', 'Cy']);
  run(r, 61000);
  Object.assign(a, { ship: 'frigate', hull: 420, guns: 30 });
  b.cash = 1000; b.bank = 5000; b.cargo = { silk: 10 };
  assert.equal(r.act(c, { a: 'bounty', id: b.id, n: 500 }), undefined);
  atSea(r, a, 500, 200); atSea(r, b, 540, 200);
  const gold = a.cash;
  assert.equal(r.act(a, { a: 'attack', id: b.id }), undefined);
  assert.ok(r.act(a, { a: 'sail', to: 'gull' }));
  run(r, 20000);
  assert.equal(b.battle, null); assert.ok(b.port); assert.ok(b.hull > 0);
  assert.equal(b.cash, 750); assert.ok(b.bank >= 5000); assert.equal(b.cargo.silk, 5);
  assert.equal(a.cash, gold + 250 + 500); assert.equal(a.cargo.silk, 5); assert.equal(a.sunk, 1);
  assert.equal(r.battles.size, 0); assert.ok(a.voyage && a.voyage.held == null);
});
test('distance, truce and pacts block attacks', () => {
  const [r, a, b] = game();
  atSea(r, a, 100, 300); atSea(r, b, 700, 200);
  assert.match(r.act(a, { a: 'attack', id: b.id }), /far/);
  atSea(r, b, 130, 300); b.safe = r.now + 5000;
  assert.match(r.act(a, { a: 'attack', id: b.id }), /truce/);
  b.safe = 0; r.act(a, { a: 'pact', id: b.id }); r.act(b, { a: 'pact', id: a.id });
  assert.match(r.act(a, { a: 'attack', id: b.id }), /pact/);
  r.act(a, { a: 'pact', id: b.id });
  assert.match(r.act(a, { a: 'attack', id: b.id }), /truce/);
});
test('a friend can join a pirate battle and the loot is shared', () => {
  const [r, a, b] = game();
  for (const p of [a, b]) Object.assign(p, { ship: 'frigate', hull: 420, guns: 30 });
  atSea(r, a, 500, 200); atSea(r, b, 540, 200);
  r.pirates(a);
  const id = a.battle;
  assert.match(r.act(b, { a: 'aid', id, side: 1 }), /pirates/);
  assert.equal(r.act(b, { a: 'aid', id, side: 0 }), undefined);
  run(r, 40000);
  assert.ok(a.cash > 3000 && b.cash > 3000 && !a.battle && !b.battle);
});
test('fleeing, both ships leaving and the year ending mid-battle all clean up', () => {
  for (let seed = 1; seed < 30; seed++) {
    const [r, a, b] = game(['Ann', 'Bo'], seed);
    run(r, 61000);
    atSea(r, a, 500, 200); atSea(r, b, 540, 200); r.act(a, { a: 'attack', id: b.id });
    r.act(a, { a: 'flee' }); r.act(b, { a: 'flee' });
    if (seed % 2) r.end = r.now + 3000;
    run(r, 30000);
    if (seed % 2) { assert.equal(r.phase, 'over'); assert.ok(r.view(a, r.now).final.length === 2); }
    assert.equal(a.battle, null); assert.equal(b.battle, null); assert.equal(r.battles.size, 0);
  }
});
test('a player never sees another player’s cargo or token', () => {
  const [r, a, b] = game();
  b.cargo = { rum: 7 };
  const text = JSON.stringify(r.view(a, 0));
  assert.ok(!text.includes(b.token)); assert.ok(!('cargo' in r.view(a, 0).players[1]));
});
test('names are cleaned, full rooms refuse', () => {
  assert.equal(cleanName('<b>\u0000 x'), 'b x'); assert.equal(cleanName(''), 'Captain');
  const r = new Room('T', {}, 0);
  for (let i = 0; i < 8; i++) assert.ok(r.join('Same'));
  assert.equal(new Set([...r.players.values()].map((p) => p.name)).size, 8);
  assert.equal(r.join('Nine'), null);
});
test('computer captains play whole years without breaking any rule', () => {
  const worths = [];
  for (let seed = 1; seed <= 8; seed++) {
    const r = new Room('T', { minutes: 20, bots: 3 }, 0, rng(seed * 77));
    r.start(0);
    for (let t = 0; t <= 20 * 60000; t += 100) {
      r.tick(t);
      if (t % 1000) continue;
      for (const p of r.players.values()) {
        assert.ok(p.cash >= 0 && Number.isFinite(p.cash)); assert.ok(p.hull > 0 && p.hull <= SHIPS[p.ship].hull);
        assert.ok(cargoUsed(p) <= SHIPS[p.ship].cargo); assert.ok(!!p.port !== !!p.voyage);
        for (const g in p.cargo) assert.ok(GOODS[g] && p.cargo[g] > 0 && Number.isInteger(p.cargo[g]));
      }
    }
    assert.equal(r.phase, 'over');
    worths.push(...r.final.map((f) => f.worth));
  }
  worths.sort((a, b) => a - b);
  console.log('worth after 20 minutes: low', worths[0], 'middle', worths[12], 'high', worths.at(-1));
});

test('friends see the captain you made, and a bad face is replaced', () => {
  const r = new Room('TEST', { minutes: 10 }, 0, rng(1));
  const a = r.join('Ann', false, '2-5-6-0-0-0-7-3'), b = r.join('Bo', false, '<svg onload=x>'), c = r.join('Cy');
  assert.equal(r.view(b, 0).players.find((p) => p.id === a.id).face, '2-5-6-0-0-0-7-3');
  for (const p of [b, c]) assert.ok(isFace(p.face));
  for (const bad of ['3-0-0-0-0-0-0-0', '0-0-0', null, {}, '0-0-0-0-0-0-0-99']) assert.ok(!isFace(bad));
});
test('every choice in the captain creator can be drawn', () => {
  assert.ok(CREW.every(isFace) && new Set(CREW).size === CREW.length);
  PARTS.forEach((part, i) => { for (let n = 0; n < countOf(part); n++) for (const body of [0, 1, 2]) {
    const f = [body, 2, 2, 2, 0, 0, 0, 2]; f[i] = n;
    assert.doesNotMatch(drawFace(f.join('-')), /undefined|NaN/);
  } });
});

test('steering by hand: every heading from every harbour stays at sea, and pushing in docks', () => {
  for (const id of Object.keys(PORTS)) for (const [dx, dy] of [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]) {
    const { pts, dock } = steer(dockOf(id), dx, dy, id);
    for (const q of pts) {
      assert.ok(q.x >= 21 && q.x <= 979 && q.y >= 21 && q.y <= 599, `${id} leaves the map`);
      for (const i of Object.values(PORTS)) assert.ok(Math.hypot(q.x - i.x, q.y - i.y) > i.r + 5, `${id} runs aground`);
    }
    if (dock) assert.deepEqual(pts.at(-1), dockOf(dock));
  }
});
test('steering by hand: cast off, turn, stop, dock, and late or bad keys', () => {
  const r = new Room('AAAA', { minutes: 20 }, 0, () => 0.9), a = r.join('Ann'); r.start(0); a.port = 'thorn'; a.voyage = null;
  assert.ok(r.act(a, { a: 'steer', dx: 5, dy: 0, from: 'thorn' })); assert.ok(r.act(a, { a: 'steer', dx: '1', dy: 0, from: 'thorn' })); assert.ok(r.act(a, { a: 'steer' }));
  r.act(a, { a: 'steer', dx: 1, dy: 0, from: 'gull' }); assert.equal(a.port, 'thorn'); // a late key
  r.act(a, { a: 'steer', dx: 0, dy: 0, from: 'thorn' }); assert.equal(a.port, 'thorn');
  r.act(a, { a: 'steer', dx: 1, dy: 0, from: 'thorn' }); assert.equal(a.port, null);
  const x0 = r.pos(a).x; let t = 0;
  const run = (ms) => { for (const end = t + ms; t < end;) r.tick(t += 100); };
  run(2000); assert.ok(Math.abs(r.pos(a).x - x0 - 90) < 6, 'sails at the usual speed');
  r.act(a, { a: 'steer', dx: 0, dy: 0 }); const at = r.pos(a); run(3000); assert.ok(Math.hypot(r.pos(a).x - at.x, r.pos(a).y - at.y) < 0.1 && a.voyage.stop);
  r.act(a, { a: 'steer', dx: -1, dy: 0 }); run(2500); assert.equal(a.port, 'thorn'); assert.equal(a.voyage, null);
  r.act(a, { a: 'sail', to: 'moss' }); r.act(a, { a: 'steer', dx: 0, dy: 0 }); assert.ok(!a.voyage.free, 'letting go does not stop a clicked voyage');
  run(1000); r.act(a, { a: 'steer', dx: 0, dy: -1 }); assert.ok(a.voyage.free); r.act(a, { a: 'sail', to: 'gull' }); assert.ok(!a.voyage.free);
});
test('steering by hand: pirates still find you, a battle stops the ship, and a first mate docks it', () => {
  const r = new Room('AAAA', { minutes: 20 }, 0), a = r.join('Ann'), b = r.join('Bo'); r.start(0); a.port = 'thorn'; a.voyage = null; a.trips = 5; r.rng = () => 0.1;
  r.act(a, { a: 'steer', dx: 1, dy: 0, from: 'thorn' });
  for (let t = 100; t < 20000 && !a.battle; t += 100) { r.tick(t); if (t % 300 === 0) r.act(a, { a: 'steer', dx: 1, dy: t % 600 ? 1 : -1 }); }
  assert.ok(a.battle); const at = r.pos(a);
  r.act(a, { a: 'steer', dx: -1, dy: 0 }); assert.ok(Math.abs(r.pos(a).x - at.x) < 0.1);
  const f = r.battles.get(a.battle); for (const u of f.units) if (u.npc) u.state = 'sunk';
  r.endBattle(f, 0); assert.ok(a.voyage.stop && a.voyage.held == null && Math.abs(r.pos(a).x - at.x) < 0.1);
  r.quit(a); for (let t = r.now + 100, e = t + 60000; t < e && !a.port; t += 100) { a.voyage.enc = 0; r.tick(t); } assert.ok(a.port);
});

const quiet = (r) => { r.nextEvent = 1e12; };
test('orders: fair pay, never to a cheap harbour, and never with goods bought there', () => {
  for (let seed = 1; seed < 40; seed++) for (const cash of [40, 700, 9000, 400000]) {
    const [r, a] = game(['Ann'], seed); a.cash = cash; r.act(a, { a: 'task' }); const c = a.task, base = GOODS[c.g].base;
    assert.ok(r.bias[c.to][c.g] >= 1 && c.to !== a.port && Number.isInteger(c.n) && c.n > 0 && c.n <= SHIPS[a.ship].cargo); assert.ok(c.pay <= base * c.n * 1.65 + 430); if (cash >= 700) assert.ok(base * c.n <= cash * 0.61);
  }
  const [r, a] = game(); const c = { id: 999, g: 'salt', n: 10, to: a.port, pay: 900 }; a.task = c; a.cargo = {}; a.store[a.port] = {};
  assert.equal(r.act(a, { a: 'buy', g: 'salt', n: 10 }), undefined);
  assert.match(r.act(a, { a: 'deliver', id: 999 }), /another harbour/);
  if (PORTS[a.port].has.includes('store') || a.store[a.port]) { r.act(a, { a: 'stow', g: 'salt', n: 10 }); r.act(a, { a: 'fetch', g: 'salt', n: 10 }); }
  assert.match(r.act(a, { a: 'deliver', id: 999 }), /another harbour/, 'a warehouse does not hide where goods came from');
  const home = a.port; r.land(a, home, true); assert.match(r.act(a, { a: 'deliver', id: 999 }), /another harbour/, 'nor does a trip around the bay');
  a.cargo.salt += 10; assert.equal(r.act(a, { a: 'deliver', id: 999 }), undefined); assert.equal(a.orders, 1);
});
test('buying the same good again makes one log line', () => {
  const [r, a] = game(); a.cash = 1e5; for (let i = 0; i < 5; i++) r.act(a, { a: 'buy', g: 'salt', n: 1 });
  assert.match(a.log.at(-1).text, /^Bought 5 salt/); assert.equal(a.log.filter((l) => /^Bought/.test(l.text)).length, 1);
});
test('boarding: only weak ships, wins cargo, failure hurts but never sinks', () => {
  let won = 0, lost = 0;
  for (let seed = 1; seed < 60; seed++) {
    const [r, a] = game(['Ann'], seed); quiet(r); atSea(r, a, 500, 200); r.pirates(a); const b = r.battles.get(a.battle);
    assert.ok(r.act(a, { a: 'board' }), 'too early'); r.now += 3000; assert.match(r.act(a, { a: 'board' }), /Too strong/);
    const foe = r.aimOf(b, b.units[0]); foe.hull = 1; b.units[0].hull = a.hull = 10; r.now += 1;
    const view = r.battleView(a); assert.ok(view.board >= 20 && view.board <= 90 && view.flee >= 25);
    assert.equal(r.act(a, { a: 'board' }), undefined);
    const e = b.ev.at(-1).t === 'sunk' ? b.ev.at(-2) : b.ev.at(-1);
    if (e.t === 'boarded') { won++; assert.equal(foe.state, 'sunk'); assert.ok(b.loot[0].cargo[e.g] === e.n && e.n > 0); }
    else { lost++; assert.equal(e.t, 'repelled'); assert.equal(a.hull, 1); assert.match(r.act(a, { a: 'board' }), /not ready/); }
    r.finish(); r.view(a, r.now);
  }
  assert.ok(won > 10 && lost > 10);
});
test('leaving a running game keeps the seat, and coming back takes the helm', () => {
  const [r, a, b] = game(); a.cash = 7777; r.quit(a); assert.ok(a.bot && a.away); assert.equal(r.byToken(a.token), a); assert.equal(r.byToken('x'), undefined);
  r.back(a); assert.ok(!a.bot && !a.away && a.cash === 7777); assert.ok(!r.humans().some((p) => p.away)); void b;
});
test('awards, and the host changes the lobby', () => {
  const [r, a, b] = game(); b.sunk = 3; a.sale = { gold: 500, g: 'salt', n: 9 }; r.finish();
  assert.deepEqual(r.awards.map((x) => [x.title, x.id]), [['Most sunk', b.id], ['Best sale', a.id]]);
  const q = new Room('T', { bots: 1 }, 0), h = q.join('Ann'), o = q.join('Bo');
  assert.ok(q.act(o, { a: 'setup', bots: 3 })); q.act(h, { a: 'setup', bots: 3 }); q.act(h, { a: 'setup', level: 'hard' }); q.act(h, { a: 'setup', minutes: 40 }); q.act(h, { a: 'setup', level: 'toString' });
  assert.equal(q.players.size, 5); assert.equal(q.level, 'hard'); assert.equal(q.len, 2400000); assert.equal(q.host, h.id);
});

test('the last month: orders pay double and the richest captain gets a bounty', () => {
  const [r, a, b] = game(); a.cash = 90000; const at = (m) => r.t0 + (r.len * (m + 0.01)) / 12;
  r.tick(at(10)); assert.equal(a.bounty, 0); r.act(a, { a: 'task' }); assert.ok(!a.task.double);
  const pay = a.task.pay, worth = r.worth(a); r.tick(at(11));
  assert.ok(a.task.double); assert.equal(a.task.pay, pay * 2); r.act(b, { a: 'task' }); assert.ok(b.task.double && b.task.pay <= (GOODS[b.task.g].base * b.task.n * 1.65 + 430) * 2);
  assert.ok(Math.abs(a.bounty - worth * 0.1) < 200); assert.equal(b.bounty, 0);
  const n = a.bounty; r.tick(at(11.2)); assert.equal(a.bounty, n, 'only once');
  const q = new Room('T', { minutes: 10 }, 0), solo = q.join('Ann'); q.start(0); q.tick(q.len * 0.95); assert.equal(solo.bounty, 0);
});
