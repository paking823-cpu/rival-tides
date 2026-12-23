import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, cleanName } from '../src/game.js';
import { PORTS, SHIPS, GOODS, dockOf, route, buyCost, sellGain, maxBuy, cargoUsed, isFace, CREW, FACE, PARTS, countOf } from '../public/shared.js';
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
test('first captain to deliver gets the order', () => {
  const [r, a, b] = game();
  const c = r.contracts[0];
  a.port = b.port = c.to; a.cargo = { [c.g]: c.n }; b.cargo = { [c.g]: c.n };
  assert.equal(r.act(a, { a: 'deliver', id: c.id }), undefined);
  assert.equal(a.cash, 3000 + c.pay);
  assert.ok(r.act(b, { a: 'deliver', id: c.id }));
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
