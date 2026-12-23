import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/game.js';
import { PORTS } from '../public/shared.js';
import { nextStep, bestPort } from '../public/guide.js';

const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

test('doing exactly what the guide says always ends in a sale', () => {
  let good = 0, most = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const r = new Room('T', { minutes: 20 }, 0, rng(seed * 991)), p = r.join('A');
    r.start(0);
    const trip = { paid: {}, made: null, trips: 0 }, scr = { chart: false, open: null, sel: null, waiting: false };
    let step, n = 0;
    for (; n < 200; n++) {
      const v = r.view(p, r.now);
      step = nextStep({ my: v.my, market: v.market, trip, screen: { ...scr, fight: !!p.battle } });
      if (step.done) break;
      const t = step.point, cash = p.cash;
      if (!t) { for (let i = 0; i < 10; i++) r.tick(r.now + 100); scr.chart = false; scr.sel = null; continue; }
      if (t === '[data-ui="open:market"]') scr.open = 'market';
      else if (t === '[data-ui="close"]') scr.open = null;
      else if (t === '.sign3') { scr.chart = !scr.chart; scr.open = null; }
      else if (t.startsWith('[data-ui="sel:')) { scr.sel = t.slice(14, -2); assert.ok(PORTS[scr.sel]); }
      else if (t.includes('sail')) { assert.equal(r.act(p, { a: 'sail', to: scr.sel }), undefined); trip.trips++; }
      else if (t.startsWith('[data-buy')) { const g = t.slice(11, -2), had = p.cargo[g] || 0; let k = 600; while (k && r.act(p, { a: 'buy', g, n: k })) k--; assert.ok(k); trip.paid[g] = [had + k, (trip.paid[g]?.[1] || 0) + cash - p.cash]; }
      else if (t.startsWith('[data-sell')) { const g = t.slice(12, -2); assert.equal(r.act(p, { a: 'sell', g, n: p.cargo[g] }), undefined); trip.made = p.cash - cash - trip.paid[g][1]; }
      else assert.fail(`Unknown target ${t}`);
    }
    assert.ok(step.done, `seed ${seed} never finished: ${step.text}`);
    if (trip.made > 0) good++;
    most = Math.max(most, trip.trips);
  }
  console.log(`guided trips that made money: ${good} of 60, most voyages needed: ${most}`);
  assert.ok(good >= 57);
});
test('the guide prefers a harbour known to pay more', () => {
  const seen = { moss: { prices: { salt: 90 } }, gull: { prices: { salt: 40 } } };
  assert.equal(bestPort({ port: 'bell', seen }, 'salt', 50), 'moss');
  assert.ok(!['moss', 'gull'].includes(bestPort({ port: 'bell', seen }, 'salt', 95)));
});
