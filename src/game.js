// One match. The server owns every number; browsers only send requests.
import { randomUUID } from 'node:crypto';
import { steer, DOCKING,
  GOODS, PORTS, SHIPS, ARMS, MONTHS, MAX_AMMO, GUN_SPACE, STORE_PRICE, STORE_CAP, ROUND_PRICE, REACH,
  dockOf, isFace, CREW, cargoUsed, buyCost, sellGain, maxBuy, repairCost, tradeIn, along, lengthOf, route, DEPTH,
} from '../public/shared.js';

const G = Object.keys(GOODS), P = Object.keys(PORTS);
const SPEED = 45, MAX_PLAYERS = 8;
const BOTS = ['Ysolde Marr', 'Tobias Crake', 'Nan Oriel'];
const BOT_FACES = ['0-1-9-5-0-2-2-4', '1-5-3-0-4-1-1-5', '0-4-5-2-0-3-5-7'];
const PIRATES = ['Grey Widow', 'Hollow Jack', 'The Tallow Man', 'Red Osprey', 'Mother Brine', 'Ninefinger', 'The Lampless', 'Old Kestrel'];
const LOOT = { cutter: 900, schooner: 4200, brig: 12000, galleon: 30000, frigate: 42000 };

export const cleanName = (s) => String(s ?? '').replace(/[\p{C}<>]/gu, '').trim().slice(0, 18) || 'Captain';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const whole = (v, max = 1e12) => (Number.isSafeInteger(v) && v > 0 && v <= max ? v : 0);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Computer captains. know: true sees every price, false only what the captain has seen. spend: share of cash
// used on one cargo. wait: how slow they are in port. luck: how badly they judge a deal (0 always picks the best).
const LEVELS = { easy: { know: false, spend: 0.45, wait: 2, luck: 1.5 }, normal: { know: false, spend: 0.8, wait: 1.3, luck: 1 }, hard: { know: true, spend: 0.9, wait: 1, luck: 1 } };
const LAST = 11; // December
const WEAK = 0.5; // a ship can be boarded once its hull is this low

export class Room {
  constructor(code, opts = {}, now = 0, rng = Math.random) {
    this.level = LEVELS[opts.level] ? opts.level : 'normal';
    Object.assign(this, { code, now, rng, phase: 'lobby', host: null, dirty: true, lastSeen: now });
    this.len = ([10, 20, 40].includes(opts.minutes) ? opts.minutes : 20) * 60000;
    this.players = new Map();
    this.chat = []; this.events = []; this.battles = new Map();
    this.ids = 0;
    this.addBots(opts.bots);
  }
  id() { return ++this.ids; }
  r(a, b) { return a + this.rng() * (b - a); }
  pick(list) { return list[Math.floor(this.rng() * list.length)]; }
  humans() { return [...this.players.values()].filter((p) => !p.bot); }
  byToken(t) { return typeof t === 'string' ? [...this.players.values()].find((p) => (!p.bot || p.away) && p.token === t) : undefined; }
  // A captain who pressed Leave takes the ship back from the first mate.
  back(p) { if (p.away) { p.bot = p.away = false; this.say(`${p.name} is back at the helm.`); } }

  addBots(n) {
    this.bots = clamp(Math.floor(Number(n)) || 0, 0, 3);
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    for (let i = 0; i < this.bots; i++) this.join(BOTS[i], true, BOT_FACES[i]);
  }

  // ---- people ----
  join(name, bot = false, face = null) {
    if (this.phase === 'over') return null;
    if (this.players.size >= MAX_PLAYERS) return null;
    const used = new Set([...this.players.values()].map((p) => p.flag));
    const names = new Set([...this.players.values()].map((p) => p.name));
    let nm = name;
    for (let i = 2; names.has(nm); i++) nm = `${name.slice(0, 15)} ${i}`;
    const p = {
      id: this.id(), token: randomUUID(), name: nm, bot, conn: null, face: isFace(face) ? face : CREW[this.players.size % CREW.length],
      flag: [0, 1, 2, 3, 4, 5, 6, 7].find((f) => !used.has(f)),
      cash: 3000, bank: 0, debt: 0, ship: 'cutter', hull: SHIPS.cutter.hull, guns: 4, pot: 3, chain: 2,
      cargo: {}, store: {}, port: this.pick(P), voyage: null, battle: null, seen: {}, tips: [], log: [],
      pacts: new Set(), asks: new Set(), bounty: 0, safe: 0, trips: 0, sunk: 0, think: 0, away: false, again: false, orders: 0, task: null, askAt: 0, sale: null, local: null,
    };
    this.players.set(p.id, p);
    if (!bot && !this.host) this.host = p.id;
    if (this.phase === 'play') { p.safe = this.now + 60000; this.land(p, p.port, true); }
    if (!bot) this.say(`${nm} joined.`);
    return p;
  }
  left(p) {
    this.dirty = true;
    if (this.host === p.id) this.host = (this.humans().find((q) => q.conn) || p).id;
  }
  quit(p) {
    if (this.phase === 'lobby') this.players.delete(p.id);
    else if (this.phase === 'play') p.bot = p.away = true; // a computer captain takes over the ship
    this.say(this.phase === 'play' ? `${p.name} left. A first mate has taken the helm.` : `${p.name} left.`);
    if (this.host === p.id) this.host = this.humans().find((q) => q.id !== p.id)?.id ?? null;
  }
  say(text, from = null) { this.chat.push({ id: this.id(), text, from }); this.chat = this.chat.slice(-40); this.dirty = true; }
  log(p, text) { p.log.push({ id: this.id(), m: this.month, text }); p.log = p.log.slice(-40); this.dirty = true; }

  // Buying the same good again and again makes one line in the log, not ten.
  tally(p, word, g, n, gold) {
    const last = p.log.at(-1), key = `${word}${g}${p.port}${p.trips}`;
    if (last?.key === key) { p.log.pop(); n += last.n; gold += last.gold; }
    this.log(p, `${word} ${n} ${GOODS[g].name.toLowerCase()} for ${fmt(gold)}.`);
    Object.assign(p.log.at(-1), { key, n, gold });
  }

  // ---- match ----
  start(now) {
    this.now = now;
    this.phase = 'play'; this.t0 = now; this.end = now + this.len; this.month = 0;
    this.bias = {}; this.drift = {}; this.press = {}; this.seasons = [];
    for (const g of G) {
      const order = [...P].sort(() => this.rng() - 0.5);
      order.forEach((port, i) => {
        (this.bias[port] ??= {})[g] = i === 0 ? 0.6 : i === P.length - 1 ? 1.55 : this.r(0.8, 1.25);
        (this.drift[port] ??= {})[g] = 1;
        (this.press[port] ??= {})[g] = 0;
      });
    }
    for (let i = 0; i < 22; i++) this.seasons.push({ port: this.pick(P), g: this.pick(G), month: i % 12, up: this.rng() < 0.5 });
    this.nextDrift = this.nextDecay = now; this.nextEvent = now + 25000;
    this.ban = this.pick(P);
    for (const p of this.players.values()) { p.safe = now + 60000; this.land(p, p.port, true); }
    this.say('The year begins. The richest captain on New Year’s Eve wins.');
  }
  price(port, g, exact = false) {
    const s = this.seasons.find((q) => q.port === port && q.g === g && q.month === this.month);
    const e = this.events.find((q) => q.port === port && q.g === g);
    const move = this.bias[port][g] * (s ? (s.up ? 1.7 : 0.6) : 1) * (e ? e.mult : 1) * this.drift[port][g];
    const v = GOODS[g].base * move ** GOODS[g].swing * (exact ? 1 : Math.exp(this.press[port][g]));
    return Math.max(1, Math.round(v));
  }
  prices(port) { return Object.fromEntries(G.map((g) => [g, this.price(port, g)])); }
  worth(p) {
    let v = p.cash + p.bank - p.debt + tradeIn(p) + p.guns * ARMS.gun.price * 0.5;
    for (const [g, n] of Object.entries(p.cargo)) v += n * GOODS[g].base;
    for (const st of Object.values(p.store)) for (const [g, n] of Object.entries(st)) v += n * GOODS[g].base;
    return Math.round(v);
  }
  // A job from the governor here: take goods to another harbour. It fits the captain's ship and purse.
  makeTask(p) {
    const wealth = this.worth(p), top = clamp(Math.floor(Math.log10(Math.max(1000, wealth) / 1000) * 2.6), 2, p.orders ? G.length : G.length - 1); // no rum in a first task, customs may seize it
    const g = this.pick(G.slice(0, top)), base = GOODS[g].base;
    const most = Math.min(45, SHIPS[p.ship].cargo * 0.6, (p.cash * 0.6) / base), fives = Math.floor(most / 5), n = fives ? Math.floor(this.r(Math.min(2, fives), fives + 0.99)) * 5 : Math.max(1, Math.floor(most));
    const others = P.filter((q) => q !== p.port && !(g === 'rum' && q === this.ban)), dear = others.filter((q) => this.bias[q][g] >= 1), to = this.pick(dear.length ? dear : others);
    const secs = lengthOf(route(dockOf(p.port), dockOf(to))) / (SPEED * SHIPS[p.ship].speed), double = this.month === LAST;
    return { id: this.id(), g, n, to, from: p.port, ends: this.now + (75 + secs * 3) * 1000, pay: Math.round((base * n * this.r(1.35, 1.65) + 400) / 50) * 50 * (double ? 2 : 1), double };
  }

  tick(now) {
    if (this.phase !== 'play') { this.now = now; return; }
    this.now = now;
    const month = Math.min(11, Math.floor(((now - this.t0) / this.len) * 12));
    if (month !== this.month) {
      this.month = month;
      for (const p of this.players.values()) { p.debt = Math.ceil(p.debt * 1.06); p.bank = Math.floor(p.bank * 1.015); }
      this.ban = this.pick(P);
      // The map shows it to everyone. Only captains carrying rum need telling, so the chat stays free for people.
      for (const p of this.players.values()) if (p.cargo.rum) this.log(p, `Careful: ${PORTS[this.ban].name} seizes black rum this month.`);
      if (month === 10) this.say('Next month is the last. Every governor’s task will pay double.');
      if (month === LAST) this.lastMonth();
    }
    if (now >= this.nextDecay) {
      this.nextDecay = now + 1000;
      for (const q of P) for (const g of G) this.press[q][g] *= 0.985;
      this.dirty = true;
    }
    if (now >= this.nextDrift) {
      this.nextDrift = now + 6000;
      for (const q of P) for (const g of G) this.drift[q][g] = clamp(this.drift[q][g] * this.r(0.94, 1.064), 0.8, 1.25);
    }
    this.events = this.events.filter((e) => e.ends > now);
    if (now >= this.nextEvent) {
      this.nextEvent = now + this.r(30000, 50000);
      const e = { port: this.pick(P), g: this.pick(G), mult: this.rng() < 0.6 ? 2.1 : 0.45, ends: now + 45000 };
      this.events.push(e);
      const [good, port] = [GOODS[e.g].name, PORTS[e.port].name];
      this.say(e.mult > 1 ? `News: ${port} is desperate for ${good.toLowerCase()}. It pays far more than usual for a short while.`
        : `News: a glut of ${good.toLowerCase()} in ${port}. It is very cheap for a short while.`);
    }
    for (const p of this.players.values()) if (p.task && p.task.ends <= now) { p.task = null; this.log(p, 'You ran out of time for the governor’s task.'); }
    for (const p of this.players.values()) if (p.voyage && !p.battle) this.sailOn(p);
    for (const b of this.battles.values()) this.fight(b);
    for (const p of this.players.values()) if (p.bot && p.port && now >= p.think) this.botTurn(p);
    if (now >= this.end) this.finish();
  }
  // The last month gives captains who are behind a chance: double pay for tasks, and a bounty on the richest.
  lastMonth() {
    for (const { task: c } of this.players.values()) if (c) { c.pay *= 2; c.double = true; c.ends = Math.max(c.ends, this.now + 60000); }
    this.say('The last month. Every governor’s task pays double.');
    if (this.players.size < 2) return;
    const top = [...this.players.values()].reduce((a, q) => (this.worth(q) > this.worth(a) ? q : a)), n = Math.max(500, Math.round(this.worth(top) / 1000) * 100);
    top.bounty += n;
    this.say(`The crown offers ${fmt(n)} gold to any captain who sinks ${top.name}.`);
  }
  finish() {
    for (const b of this.battles.values()) for (const u of b.units) if (u.pid) this.players.get(u.pid).battle = null;
    this.battles.clear();
    this.phase = 'over'; this.dirty = true; this.boss = this.host; // the host leads the next game too
    this.final = [...this.players.values()].map((p) => ({ id: p.id, worth: this.worth(p), sunk: p.sunk, trips: p.trips }))
      .sort((a, b) => b.worth - a.worth);
    const award = (title, score, text) => { const p = [...this.players.values()].reduce((a, q) => (score(q) > score(a) ? q : a)); return score(p) ? { title, id: p.id, text: text(p) } : null; };
    this.awards = [
      award('Most sunk', (p) => p.sunk, (p) => `${p.sunk}`),
      award('Best sale', (p) => p.sale?.gold || 0, (p) => `${fmt(p.sale.gold)} for ${p.sale.n} ${GOODS[p.sale.g].name.toLowerCase()}`),
      award('Most tasks', (p) => p.orders, (p) => `${p.orders}`),
    ].filter(Boolean);
    this.say(`${this.players.get(this.final[0].id).name} wins the year.`);
  }

  // ---- sailing ----
  progress(v) { return v.held ?? clamp((this.now - v.start) / v.dur, 0, 1); }
  pos(p) { return p.voyage ? along(p.voyage.pts, this.progress(p.voyage)) : dockOf(p.port); }
  hold(p) { p.voyage.held ??= this.progress(p.voyage); }
  resume(p) { const v = p.voyage; if (v?.free) return this.helm(p, 0, 0); if (v?.held != null) { v.start = this.now - v.held * v.dur; delete v.held; } }
  setCourse(p, to) {
    const pts = route(this.pos(p), dockOf(to)), len = lengthOf(pts);
    const old = p.voyage;
    p.voyage = { to, pts, start: this.now, dur: Math.max(500, (len / (SPEED * SHIPS[p.ship].speed)) * 1000) };
    if (old) { p.voyage.enc = (old.enc || old.risk) && this.r(0.2, 0.8); p.voyage.storm = 0; }
    else {
      p.trips++;
      p.voyage.enc = p.trips > 1 && this.rng() < 0.42 ? this.r(0.25, 0.75) : 0;
      p.voyage.storm = p.trips > 2 && this.rng() < 0.06 ? this.r(0.2, 0.6) : 0;
    }
    p.port = null;
  }
  // Steering by hand. A direction of 0, 0 stops the ship. risk: how far until pirates turn up.
  helm(p, dx, dy) {
    const old = p.voyage, at = this.pos(p), left = old ? at.left : false, home = p.port;
    let risk = 0, skip = home;
    if (old) {
      const len = lengthOf(old.pts), f = this.progress(old);
      if (old.free) { risk = old.risk && Math.max(1, old.risk - len * f); skip = old.skip; } else if (old.enc) risk = Math.max(1, len * (old.enc - f));
      if (skip && dist(at, dockOf(skip)) >= DOCKING) skip = null;
    } else if (++p.trips > 1 && this.rng() < 0.42) risk = this.r(80, 350);
    // The smallest nudge sideways keeps the ship facing the way it was.
    const { pts, dock } = dx || dy ? steer(at, dx, dy, skip) : { pts: [at], dock: null };
    const nudge = { x: at.x + (left ? -0.01 : 0.01), y: at.y }, stop = pts.length < 2, path = stop ? [{ x: at.x, y: at.y }, nudge] : pts;
    if (!stop && !dx && left) path.forEach((q, i) => { if (i && Math.abs(q.x - path[i - 1].x) < 0.01) q.x = path[i - 1].x - 0.001; });
    const len = lengthOf(path), end = path.at(-1);
    p.voyage = {
      to: dock || P.reduce((a, q) => (dist(dockOf(q), end) < dist(dockOf(a), end) ? q : a)), pts: path, start: this.now, dur: Math.max(1, (len / (SPEED * SHIPS[p.ship].speed)) * 1000),
      free: true, stop, dock, skip, risk, enc: risk && risk < len ? risk / len : 0, storm: 0,
    };
    p.port = null;
  }
  sailOn(p) {
    const v = p.voyage, f = this.progress(v);
    if (v.held != null) return;
    if (v.free) {
      if (p.bot) this.setCourse(p, v.to); // the first mate makes for the nearest harbour
      else if (v.enc && f >= v.enc) { v.enc = v.risk = 0; this.pirates(p); }
      else if (f >= 1 && v.dock) this.land(p, v.dock);
      else if (f >= 1 && !v.stop) { this.helm(p, 0, 0); this.dirty = true; }
      return;
    }
    if (v.storm && f >= v.storm) {
      const to = this.pick(P.filter((q) => q !== v.to));
      this.setCourse(p, to);
      this.log(p, `A storm blew you off course, towards ${PORTS[to].name}.`);
    } else if (v.enc && f >= v.enc) { v.enc = 0; this.pirates(p); }
    else if (f >= 1) this.land(p, v.to);
  }
  land(p, port, quiet = false) {
    p.voyage = null; p.port = port; this.rest(p);
    if (p.local?.port !== port) p.local = { port, goods: {} };
    if (!quiet) this.log(p, `Dropped anchor in ${PORTS[port].name}.`);
    if (port === this.ban && p.cargo.rum) {
      this.log(p, `Customs seized ${p.cargo.rum} crates of black rum.`);
      delete p.cargo.rum;
    }
    this.look(p);
  }
  rest(p) { p.think = this.now + this.r(8000, 15000) * LEVELS[this.level].wait; }
  look(p) { p.seen[p.port] = { m: this.month, prices: this.prices(p.port) }; }

  // ---- battles ----
  unit(p, side) {
    p.voyage && this.hold(p);
    return { id: this.id(), pid: p.id, side, name: p.name, flag: p.flag, ship: p.ship, hull: p.hull, max: SHIPS[p.ship].hull, guns: p.guns, load: 0, slow: 0, target: 0, dealt: 0, state: 'up', fleeAt: 0, special: 0 };
  }
  pirates(p) {
    const tiers = Object.keys(LOOT), top = tiers.indexOf(p.ship), age = (this.now - this.t0) / this.len;
    const n = 1 + Math.floor(this.rng() * Math.min(4, 1 + top + age * 2));
    const units = [this.unit(p, 0)];
    for (let i = 0; i < n; i++) {
      const ship = tiers[clamp(Math.floor(this.r(0, top + 0.6)), 0, 3)], s = SHIPS[ship], hull = Math.round(s.hull * 0.55);
      units.push({ id: this.id(), pid: 0, side: 1, name: this.pick(PIRATES.filter((x) => units.every((u) => u.name !== x))), ship, hull, max: hull, guns: Math.ceil(s.guns * 0.6), load: 0, slow: 0, target: 0, dealt: 0, state: 'up', npc: true });
    }
    this.log(p, `${n === 1 ? 'A pirate ship is' : `${n} pirate ships are`} closing in.`);
    this.openBattle(units, this.pos(p), false);
  }
  openBattle(units, pos, pvp) {
    const b = { id: this.id(), pos: { x: pos.x, y: pos.y }, units, pvp, begun: this.now, last: this.now, loot: [{ gold: 0, cargo: {} }, { gold: 0, cargo: {} }], ev: [] };
    for (const u of units) if (u.pid) this.players.get(u.pid).battle = b.id;
    this.battles.set(b.id, b);
    this.dirty = true;
  }
  foes(b, u) { return b.units.filter((q) => q.state === 'up' && q.side !== u.side); }
  hurt(b, by, u, dmg) {
    if (u.state !== 'up') return;
    dmg = Math.min(dmg, u.hull);
    u.hull -= dmg; by.dealt += dmg;
    const p = u.pid && this.players.get(u.pid);
    if (p) p.hull = u.hull;
    if (u.hull > 0) return;
    u.state = 'sunk';
    b.ev.push({ t: 'sunk', u: u.id });
    const pot = b.loot[by.side], killer = by.pid && this.players.get(by.pid);
    if (killer) killer.sunk++;
    if (!p) { pot.gold += Math.round(LOOT[u.ship] * this.r(0.7, 1.3)); return; }
    // A sunk captain keeps the ship and the bank account, and washes ashore.
    const gold = Math.floor(p.cash * 0.25);
    p.cash -= gold; pot.gold += gold;
    for (const g of Object.keys(p.cargo)) {
      const n = Math.ceil(p.cargo[g] / 2);
      p.cargo[g] -= n; pot.cargo[g] = (pot.cargo[g] || 0) + n;
      if (!p.cargo[g]) delete p.cargo[g];
    }
    if (killer && p.bounty) {
      this.say(`${killer.name} sank ${p.name} and collected the ${fmt(p.bounty)} gold bounty.`);
      killer.cash += p.bounty; p.bounty = 0;
    } else if (killer) this.say(`${killer.name} sank ${p.name}.`);
    p.hull = Math.ceil(SHIPS[p.ship].hull * 0.4);
    p.guns = Math.ceil(p.guns * 0.75);
    p.battle = null; p.safe = this.now + 45000;
    const near = P.reduce((a, q) => (dist(PORTS[q], b.pos) < dist(PORTS[a], b.pos) ? q : a));
    this.log(p, `Beaten. You lost ${fmt(gold)} gold and half your cargo, and washed up in ${PORTS[near].name}.`);
    this.land(p, near, true);
    p.conn?.send({ k: 'sunk', gold, port: near });
  }
  fight(b) {
    const dt = Math.min(500, this.now - b.last);
    b.last = this.now;
    const ready = this.now - b.begun > 2500;
    for (const u of b.units) {
      if (u.state !== 'up' || !ready) continue;
      const foes = this.foes(b, u);
      if (!foes.length) break;
      if (u.fleeAt && this.now >= u.fleeAt) {
        u.fleeAt = 0;
        if (this.rng() < this.fleeOdds(b, u)) { this.escape(b, u); continue; }
        b.ev.push({ t: 'caught', u: u.id });
      }
      let mark = foes.find((f) => f.id === u.target);
      if (!mark) { mark = u.npc ? this.pick(foes) : foes.reduce((a, f) => (f.hull < a.hull ? f : a)); u.target = mark.id; }
      const owner = u.pid && this.players.get(u.pid);
      if (owner?.bot && owner.pot && foes.length > 1 && this.now > u.special) this.special(b, u, owner, 'pot');
      if (u.fleeAt) continue; // running ships do not fire
      u.load += (dt * u.guns) / ((u.npc ? 4600 : 3200) * (u.slow > this.now ? 2 : 1));
      while (u.load >= 1) {
        u.load--;
        if (mark.state !== 'up') { u.load = 0; break; }
        const hit = this.rng() < 0.72, d = hit ? Math.round(this.r(3, 6)) : 0;
        b.ev.push({ t: 'shot', u: u.id, v: mark.id, d });
        if (hit) this.hurt(b, u, mark, d);
      }
    }
    const up = [0, 1].map((s) => b.units.filter((u) => u.side === s && u.state === 'up'));
    if (!up[0].length || !up[1].length) this.endBattle(b, up[0].length ? 0 : up[1].length ? 1 : -1);
  }
  fleeOdds(b, u) { return clamp(0.6 + SHIPS[u.ship].speed - Math.max(...this.foes(b, u).map((f) => SHIPS[f.ship].speed)), 0.25, 0.95); }
  boardOdds(u, mark) { return clamp(0.4 + 0.5 * (u.hull / u.max - mark.hull / mark.max), 0.2, 0.9); }
  aimOf(b, u) { const foes = this.foes(b, u); return foes.find((f) => f.id === u.target) || foes[0]; }
  // Boarding takes a weak ship at once, with goods from a pirate's hold. Failing costs a fifth of the hull.
  board(b, u) {
    const mark = this.aimOf(b, u);
    if (!mark) return 'No target.';
    if (u.fleeAt) return 'You are running.';
    if (mark.hull / mark.max > WEAK) return 'Too strong to board. Weaken it first.';
    if (this.now < (u.boardAt || 0)) return 'Your crew is not ready yet.';
    u.boardAt = this.now + 5000;
    if (this.rng() >= this.boardOdds(u, mark)) {
      const p = this.players.get(u.pid);
      u.hull = p.hull = Math.max(1, u.hull - Math.round(u.max * 0.2));
      b.ev.push({ t: 'repelled', u: u.id, v: mark.id });
      return;
    }
    const e = { t: 'boarded', u: u.id, v: mark.id, name: mark.name };
    if (mark.npc) {
      const value = LOOT[mark.ship] * this.r(0.8, 1.4), g = this.pick(G.filter((q) => q !== 'rum' && GOODS[q].base <= value / 5)), n = Math.min(Math.round(value / GOODS[g].base), SHIPS[mark.ship].cargo / 2);
      const pot = b.loot[u.side].cargo; pot[g] = (pot[g] || 0) + n; Object.assign(e, { g, n });
    }
    b.ev.push(e);
    this.hurt(b, u, mark, mark.hull);
  }
  special(b, u, p, kind, target) {
    if (!p[kind]) return `No ${ARMS[kind].name.toLowerCase()}s left.`;
    if (this.now < u.special) return 'Still loading.';
    const foes = this.foes(b, u);
    const mark = foes.find((f) => f.id === target) || foes.find((f) => f.id === u.target) || foes[0];
    if (!mark) return 'No target.';
    p[kind]--; u.special = this.now + 1500;
    b.ev.push({ t: kind, u: u.id, v: mark.id });
    if (kind === 'pot') for (const f of foes) this.hurt(b, u, f, 20);
    else { mark.slow = this.now + 6000; this.hurt(b, u, mark, 32); }
  }
  escape(b, u) {
    u.state = 'fled';
    b.ev.push({ t: 'fled', u: u.id });
    const p = this.players.get(u.pid);
    p.battle = null; p.safe = this.now + 15000;
    this.resume(p);
    this.log(p, 'You slipped away.');
    p.conn?.send({ k: 'fled' });
  }
  endBattle(b, side) {
    this.battles.delete(b.id);
    const won = b.units.filter((u) => u.side === side && u.state === 'up' && u.pid);
    const total = won.reduce((s, u) => s + u.dealt, 0);
    const loot = side < 0 ? null : b.loot[side];
    for (const u of won) {
      const p = this.players.get(u.pid), part = total ? u.dealt / total : 1 / won.length;
      const gold = Math.floor(loot.gold * part), got = {};
      p.cash += gold;
      for (const g of [...G].reverse()) {
        const n = Math.min(Math.floor((loot.cargo[g] || 0) * part), SHIPS[p.ship].cargo - cargoUsed(p));
        if (n > 0) { p.cargo[g] = (p.cargo[g] || 0) + n; got[g] = n; }
      }
      p.battle = null; p.safe = this.now + 6000;
      this.resume(p);
      const crates = Object.entries(got).map(([g, n]) => `${n} ${GOODS[g].name.toLowerCase()}`).join(', ');
      this.log(p, `Victory. Salvaged ${fmt(gold)} gold${crates ? ` and ${crates}` : ''}.`);
      p.conn?.send({ k: 'won', gold, crates, ev: b.ev });
    }
    b.ev = [];
    this.dirty = true;
  }

  // ---- requests from players ----
  act(p, m, now = this.now) {
    this.now = Math.max(this.now, now);
    if (m.a === 'chat') {
      const text = String(m.text ?? '').replace(/\p{C}/gu, '').trim().slice(0, 160);
      if (text) this.say(text, p.id);
      return;
    }
    if (m.a === 'start') {
      if (this.host !== p.id) return 'Only the host can start.';
      if (this.phase === 'lobby') this.start(this.now);
      return;
    }
    if (m.a === 'setup') {
      if (this.phase !== 'lobby' || this.host !== p.id) return 'Only the host can change that.';
      if ([10, 20, 40].includes(m.minutes)) this.len = m.minutes * 60000;
      if (typeof m.level === 'string' && Object.hasOwn(LEVELS, m.level)) this.level = m.level;
      if ([0, 1, 2, 3].includes(m.bots)) { this.addBots(0); this.addBots(Math.min(m.bots, MAX_PLAYERS - this.players.size)); }
      return;
    }
    if (this.phase !== 'play') return 'The game is not running.';
    const fn = Object.hasOwn(ACTIONS, m.a) && ACTIONS[m.a];
    if (!fn) return 'Unknown order.';
    const [where, run] = fn;
    if (where === 'port' && !p.port) return 'You must be in port.';
    if (where === 'sea' && (!p.voyage || p.battle)) return 'You must be at sea.';
    if (where === 'fight' && !p.battle) return 'You are not in a battle.';
    const err = run(this, p, m);
    if (!err && p.port) this.look(p);
    return err;
  }

  // ---- computer captains ----
  botTurn(p) {
    this.rest(p); const lv = LEVELS[this.level];
    const here = p.port, has = PORTS[here].has, act = (m) => this.act(p, m);
    if (p.task) act({ a: 'deliver', id: p.task.id });
    if (!p.task && this.rng() < 0.3) act({ a: 'task' });
    const job = p.task;
    for (const g of Object.keys(p.cargo)) act({ a: 'sell', g, n: p.cargo[g] - (job?.g === g ? Math.min(job.n, p.cargo[g]) : 0) });
    if (has.includes('yard')) {
      const cost = repairCost(p);
      if (cost && p.cash > cost * 2) act({ a: 'repair' });
      const next = { cutter: 'schooner', schooner: 'brig', brig: 'galleon' }[p.ship];
      if (next && p.cash > SHIPS[next].price * 1.5) act({ a: 'ship', s: next });
      const want = Math.floor(SHIPS[p.ship].guns * 0.6) - p.guns;
      if (want > 0 && p.cash > want * ARMS.gun.price * 4) act({ a: 'arm', k: 'gun', n: want });
      if (p.pot < 3 && p.cash > 10000) act({ a: 'arm', k: 'pot', n: 3 });
    }
    // A captain with a task fetches the goods and takes them where they are wanted.
    if (job && job.to !== here) { const need = job.n - (p.cargo[job.g] || 0); if (need > 0) act({ a: 'buy', g: job.g, n: need }); }
    const ready = job && job.to !== here && (p.cargo[job.g] || 0) >= job.n;
    let best = null;
    const room = SHIPS[p.ship].cargo - cargoUsed(p);
    for (const to of ready ? [job.to] : P) if (to !== here) {
      const time = 6 + dist(dockOf(here), dockOf(to)) / (SPEED * SHIPS[p.ship].speed);
      for (const g of G) {
        if (g === 'rum' && to === this.ban) continue;
        const price = this.price(here, g), n = maxBuy(price, p.cash * lv.spend, room), there = lv.know ? this.price(to, g, true) : p.seen[to]?.prices[g] ?? GOODS[g].base;
        if (!n) continue;
        const gain = (sellGain(there, n) - buyCost(price, n)) * this.r(0.1, 1.2) ** lv.luck / time;
        if (!best || gain > best.gain) best = { to, g, n, gain };
      }
    }
    if (best?.gain > 0) act({ a: 'buy', g: best.g, n: best.n });
    act({ a: 'sail', to: best?.to || (ready && job.to) || this.pick(P.filter((q) => q !== here)) });
  }

  // ---- what each player is allowed to see ----
  view(p, now) {
    const out = {
      k: 'state', now, code: this.code, phase: this.phase, host: this.host, minutes: this.len / 60000,
      chat: this.chat, me: p.id, final: this.final, awards: this.awards, again: [...this.players.values()].filter((q) => q.again).map((q) => q.name), level: this.level, bots: this.bots,
      players: [...this.players.values()].map((q) => {
        const v = q.voyage;
        return {
          id: q.id, name: q.name, flag: q.flag, face: q.face, bot: q.bot, on: q.bot || !!q.conn, ship: q.ship, port: q.port,
          v: v && { to: v.to, pts: v.pts, start: v.start, dur: v.dur, held: v.held, free: v.free, stop: v.stop, dock: v.dock }, fighting: !!q.battle, safe: q.safe,
          bounty: q.bounty, sunk: q.sunk, worth: this.phase === 'lobby' ? 0 : this.worth(q),
          pact: p.pacts.has(q.id), asked: p.asks.has(q.id), asking: q.asks.has(p.id),
        };
      }),
    };
    if (this.phase === 'lobby') return out;
    const { cash, bank, debt, ship, hull, guns, pot, chain, cargo, store, port, seen, tips, log } = p;
    Object.assign(out, {
      t0: this.t0, end: this.end, month: this.month, ban: this.ban, events: this.events,
      my: { cash, bank, debt, ship, hull, guns, pot, chain, cargo, store, port, seen, tips, log, credit: this.credit(p), orders: p.orders, task: p.task, askAt: p.askAt, local: p.local?.port === port ? p.local.goods : {} },
      market: port ? this.prices(port) : null,
      battles: [...this.battles.values()].map((b) => ({ id: b.id, pos: b.pos, pvp: b.pvp, units: b.units.filter((u) => u.state === 'up').map((u) => ({ name: u.name, side: u.side, pid: u.pid })) })),
    });
    return out;
  }
  credit(p) { return Math.max(0, Math.floor((this.worth(p) + p.debt) * 0.5) - p.debt); }
  battleView(p) {
    const b = p.battle && this.battles.get(p.battle);
    if (!b) return null;
    const mine = b.units.find((u) => u.pid === p.id && u.state === 'up'), aim = this.aimOf(b, mine), odds = (n) => Math.round(n * 20) * 5;
    return {
      flee: aim ? odds(this.fleeOdds(b, mine)) : 0, board: aim && aim.hull / aim.max <= WEAK ? odds(this.boardOdds(mine, aim)) : 0, crew: this.now >= (mine.boardAt || 0),
      k: 'battle', id: b.id, now: this.now, begun: b.begun, pvp: b.pvp, side: mine.side, me: mine.id, target: mine.target, fleeing: !!mine.fleeAt, pot: p.pot, chain: p.chain, guns: p.guns, ready: this.now >= mine.special,
      units: b.units.map(({ id, side, name, flag, ship, hull, max, state, slow }) => ({ id, side, name, flag, ship, hull, max, state, slow: slow > this.now })), ev: b.ev,
    };
  }
  flush() { for (const b of this.battles.values()) b.ev = []; }
}

const has = (p, s) => PORTS[p.port].has.includes(s);
const other = (room, p, m) => { const q = room.players.get(m.id); return q && q !== p ? q : null; };
const myUnit = (room, p) => { const b = room.battles.get(p.battle); return [b, b.units.find((u) => u.pid === p.id && u.state === 'up')]; };
const isGood = (g) => typeof g === 'string' && Object.hasOwn(GOODS, g);
const add = (box, g, n) => { box[g] = (box[g] || 0) + n; if (!box[g]) delete box[g]; };

// name: [where it is allowed, what it does]. Returning text means it was refused.
const ACTIONS = {
  buy: ['port', (r, p, { g, n }) => {
    if (!isGood(g) || !whole(n, 10000)) return 'Bad amount.';
    if (cargoUsed(p) + n > SHIPS[p.ship].cargo) return 'Not enough space in the hold.';
    const cost = buyCost(r.price(p.port, g), n);
    if (cost > p.cash) return 'Not enough gold.';
    p.cash -= cost; add(p.cargo, g, n); r.press[p.port][g] += DEPTH * n;
    if (p.local?.port !== p.port) p.local = { port: p.port, goods: {} };
    add(p.local.goods, g, n);
    r.tally(p, 'Bought', g, n, cost);
  }],
  sell: ['port', (r, p, { g, n }) => {
    if (!isGood(g) || !whole(n, 10000) || (p.cargo[g] || 0) < n) return 'You do not have that many.';
    const gain = sellGain(r.price(p.port, g), n);
    p.cash += gain; add(p.cargo, g, -n); r.press[p.port][g] -= DEPTH * n;
    if (p.local?.port === p.port && p.local.goods[g]) add(p.local.goods, g, -Math.min(n, p.local.goods[g]));
    if (gain > (p.sale?.gold || 0)) p.sale = { gold: gain, g, n };
    r.tally(p, 'Sold', g, n, gain);
  }],
  // Ask first, then fulfil: a captain has one task at a time, and nobody else can take it.
  task: ['port', (r, p) => {
    if (p.task) return 'Finish the task you have first, or give it up.';
    if (p.askAt > r.now) return 'You gave up a task. Wait a little before you ask again.';
    const c = (p.task = r.makeTask(p));
    r.log(p, `The governor asks you to take ${c.n} ${GOODS[c.g].name.toLowerCase()} to ${PORTS[c.to].name} for ${fmt(c.pay)}.`);
  }],
  giveup: ['any', (r, p) => {
    if (!p.task) return 'You have no task.';
    p.task = null; p.askAt = r.now + 30000; r.log(p, 'You gave up the governor’s task.');
  }],
  deliver: ['port', (r, p, { id }) => {
    const c = p.task;
    if (!c || c.id !== id) return 'Ask a governor for a task first.';
    if (c.to !== p.port) return 'Wrong port.';
    if ((p.cargo[c.g] || 0) < c.n) return 'Not enough crates.';
    if ((p.cargo[c.g] || 0) - (p.local?.port === p.port && p.local.goods[c.g] || 0) < c.n) return 'The governor wants goods from another harbour, not from this market.';
    add(p.cargo, c.g, -c.n); p.cash += c.pay; p.orders++; p.task = null;
    r.log(p, `Finished the governor’s task for ${fmt(c.pay)}.`);
    r.say(`${p.name} finished a governor’s task at ${PORTS[c.to].name}.`);
  }],
  round: ['port', (r, p) => {
    if (p.cash < ROUND_PRICE) return 'Not enough gold.';
    const known = new Set(p.tips.map((t) => t.text)), all = [];
    for (const s of r.seasons) if (s.month >= r.month) all.push({ m: s.month, text: `${GOODS[s.g].name} is ${s.up ? 'expensive' : 'cheap'} in ${PORTS[s.port].name} in ${MONTHS[s.month]}.` });
    for (const q of P) for (const g of G) if (r.bias[q][g] === 0.6 || r.bias[q][g] === 1.55) all.push({ m: 12, text: `${PORTS[q].name} usually has ${r.bias[q][g] < 1 ? 'cheap' : 'expensive'} ${GOODS[g].name.toLowerCase()}.` });
    const fresh = all.filter((t) => !known.has(t.text));
    if (!fresh.length) return 'Nobody has anything new to tell you.';
    p.cash -= ROUND_PRICE;
    const tip = r.pick(fresh);
    p.tips.push(tip); r.log(p, `Heard in the tavern: ${tip.text}`);
  }],
  deposit: ['port', (r, p, { n }) => {
    if (!has(p, 'bank')) return 'No bank here.';
    if (!whole(n) || n > p.cash) return 'Not enough gold.';
    p.cash -= n; p.bank += n;
  }],
  withdraw: ['port', (r, p, { n }) => {
    if (!has(p, 'bank')) return 'No bank here.';
    if (!whole(n) || n > p.bank) return 'You do not have that much in the bank.';
    p.bank -= n; p.cash += n;
  }],
  borrow: ['port', (r, p, { n }) => {
    if (!has(p, 'lender')) return 'No moneylender here.';
    if (!whole(n) || n > r.credit(p)) return 'The lender will not go that high.';
    p.debt += n; p.cash += n; r.log(p, `Borrowed ${fmt(n)}.`);
  }],
  repay: ['port', (r, p, { n }) => {
    if (!has(p, 'lender')) return 'No moneylender here.';
    if (!whole(n) || n > p.cash || n > p.debt) return 'Bad amount.';
    p.debt -= n; p.cash -= n; r.log(p, `Repaid ${fmt(n)}.`);
  }],
  repair: ['port', (r, p) => {
    if (!has(p, 'yard')) return 'No shipyard here.';
    const c = repairCost(p);
    if (c > p.cash) return 'Not enough gold.';
    p.cash -= c; p.hull = SHIPS[p.ship].hull;
    if (c) r.log(p, `Repaired the ship for ${fmt(c)}.`);
  }],
  ship: ['port', (r, p, { s }) => {
    if (!has(p, 'yard')) return 'No shipyard here.';
    if (typeof s !== 'string' || !Object.hasOwn(SHIPS, s) || s === p.ship) return 'You already sail one.';
    // A damaged ship is worth less, so trading in cannot dodge the repair bill.
    const cost = SHIPS[s].price - Math.max(0, tradeIn(p) - repairCost(p));
    if (cost > p.cash) return 'Not enough gold.';
    const guns = Math.min(p.guns, SHIPS[s].guns);
    if (cargoUsed({ cargo: p.cargo, guns }) > SHIPS[s].cargo) return 'Your cargo will not fit in that ship.';
    p.cash -= cost; p.cash += (p.guns - guns) * ARMS.gun.price * 0.5;
    p.ship = s; p.guns = guns; p.hull = SHIPS[s].hull;
    r.log(p, `Now sailing a ${SHIPS[s].name.toLowerCase()}.`);
    if (!p.bot) r.say(`${p.name} bought a ${SHIPS[s].name.toLowerCase()}.`);
  }],
  arm: ['port', (r, p, { k, n }) => {
    if (!has(p, 'yard')) return 'No shipyard here.';
    if (typeof k !== 'string' || !Object.hasOwn(ARMS, k) || !whole(n, 100)) return 'Bad amount.';
    if (n * ARMS[k].price > p.cash) return 'Not enough gold.';
    if (k === 'gun') {
      if (p.guns + n > SHIPS[p.ship].guns) return 'No more gun ports on this ship.';
      if (cargoUsed(p) + n * GUN_SPACE > SHIPS[p.ship].cargo) return 'Not enough space in the hold.';
      p.guns += n;
    } else {
      if (p[k] + n > MAX_AMMO) return `You can carry ${MAX_AMMO}.`;
      p[k] += n;
    }
    p.cash -= n * ARMS[k].price;
  }],
  rent: ['port', (r, p) => {
    if (!has(p, 'store') || p.store[p.port]) return 'No warehouse for sale here.';
    if (p.cash < STORE_PRICE) return 'Not enough gold.';
    p.cash -= STORE_PRICE; p.store[p.port] = {};
    r.log(p, `Bought a warehouse in ${PORTS[p.port].name}.`);
  }],
  stow: ['port', (r, p, { g, n }) => {
    const st = p.store[p.port];
    if (!st) return 'You have no warehouse here.';
    if (!isGood(g) || !whole(n, 10000) || (p.cargo[g] || 0) < n) return 'You do not have that many.';
    if (Object.values(st).reduce((a, b) => a + b, 0) + n > STORE_CAP) return 'The warehouse is full.';
    add(p.cargo, g, -n); add(st, g, n);
  }],
  fetch: ['port', (r, p, { g, n }) => {
    const st = p.store[p.port];
    if (!st || !isGood(g) || !whole(n, 10000) || (st[g] || 0) < n) return 'Not that many in the warehouse.';
    if (cargoUsed(p) + n > SHIPS[p.ship].cargo) return 'Not enough space in the hold.';
    add(st, g, -n); add(p.cargo, g, n);
  }],
  sail: ['any', (r, p, { to }) => {
    if (p.battle) return 'You are in a battle.';
    if (typeof to !== 'string' || !Object.hasOwn(PORTS, to) || to === p.port) return 'Pick another port.';
    r.setCourse(p, to);
  }],
  // from: the harbour the captain was in when the key went down, so a late key cannot cast off again.
  steer: ['any', (r, p, { dx, dy, from }) => {
    const way = (n) => n === 0 || n === 1 || n === -1;
    if (!way(dx) || !way(dy)) return 'Bad course.';
    if (p.battle || (p.port && ((!dx && !dy) || from !== p.port)) || (!dx && !dy && !p.voyage.free)) return;
    r.helm(p, dx, dy);
  }],
  hold: ['sea', (r, p) => { if (p.voyage.free) return r.helm(p, 0, 0); p.voyage.held == null ? r.hold(p) : r.resume(p); }],
  attack: ['sea', (r, p, m) => {
    const q = other(r, p, m);
    if (!q?.voyage || q.battle) return 'They cannot be attacked now.';
    if (p.pacts.has(q.id)) return 'You have a pact. Break it first.';
    if (r.now < q.safe) return `${q.name} is under truce for a moment.`;
    if (r.now < p.safe) return 'You are under truce for a moment.';
    if (dist(r.pos(p), r.pos(q)) > REACH) return 'Too far away. Get closer.';
    r.log(q, `${p.name} is attacking you.`); r.log(p, `You attacked ${q.name}.`);
    r.openBattle([r.unit(p, 0), r.unit(q, 1)], r.pos(q), true);
  }],
  aid: ['sea', (r, p, { id, side }) => {
    const b = r.battles.get(id);
    if (!b || (side !== 0 && side !== 1)) return 'That battle is over.';
    if (side === 1 && !b.pvp) return 'You cannot sail with the pirates.';
    if (b.units.some((u) => u.pid === p.id)) return 'You already left that battle.';
    if (dist(r.pos(p), b.pos) > REACH) return 'Too far away. Get closer.';
    if (b.units.some((u) => u.side !== side && u.pid && p.pacts.has(u.pid))) return 'You have a pact with someone on the other side.';
    b.units.push(r.unit(p, side)); p.battle = b.id;
    for (const u of b.units) if (u.pid && u.pid !== p.id && u.state === 'up') r.log(r.players.get(u.pid), `${p.name} joined ${u.side === side ? 'your side' : 'the enemy'}.`);
  }],
  target: ['fight', (r, p, { id }) => {
    const [b, u] = myUnit(r, p);
    if (!r.foes(b, u).some((f) => f.id === id)) return 'Not a target.';
    u.target = id;
  }],
  special: ['fight', (r, p, { k }) => {
    if (k !== 'pot' && k !== 'chain') return 'Bad order.';
    const [b, u] = myUnit(r, p);
    if (r.now - b.begun < 2500) return 'Not in range yet.';
    return r.special(b, u, p, k);
  }],
  board: ['fight', (r, p) => {
    const [b, u] = myUnit(r, p);
    if (r.now - b.begun < 2500) return 'Not in range yet.';
    return r.board(b, u);
  }],
  flee: ['fight', (r, p) => { const [, u] = myUnit(r, p); u.fleeAt ||= r.now + 2500; }],
  pact: ['any', (r, p, m) => {
    const q = other(r, p, m);
    if (!q) return 'No such captain.';
    if (p.pacts.has(q.id)) {
      p.pacts.delete(q.id); q.pacts.delete(p.id);
      p.safe = q.safe = r.now + 20000; // no stab in the back the same second
      return r.say(`${p.name} broke the pact with ${q.name}.`);
    }
    if (p.battle && p.battle === q.battle) return 'Not in the middle of a battle.';
    if (q.bot) return 'Computer captains make no pacts.';
    if (q.asks.delete(p.id)) { p.asks.delete(q.id); p.pacts.add(q.id); q.pacts.add(p.id); return r.say(`${p.name} and ${q.name} made a pact.`); }
    if (p.asks.delete(q.id)) return;
    p.asks.add(q.id); r.log(q, `${p.name} offers you a pact.`);
  }],
  gift: ['port', (r, p, m) => {
    const q = other(r, p, m);
    if (!q || q.port !== p.port) return 'They must be in the same port.';
    if (!whole(m.n) || m.n > p.cash) return 'Not enough gold.';
    p.cash -= m.n; q.cash += m.n;
    r.log(q, `${p.name} gave you ${fmt(m.n)} gold.`); r.log(p, `Gave ${q.name} ${fmt(m.n)} gold.`);
  }],
  bounty: ['any', (r, p, m) => {
    const q = other(r, p, m);
    if (!q) return 'No such captain.';
    if (!whole(m.n) || m.n < 500 || m.n > p.cash) return 'Not enough gold.';
    p.cash -= m.n; q.bounty += m.n;
    r.say(`${p.name} put ${fmt(m.n)} gold on ${q.name}’s head.`);
  }],
};
