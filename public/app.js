import {
  GOODS, PORTS, SHIPS, ARMS, MONTHS, MAX_AMMO, STORE_PRICE, STORE_CAP, ROUND_PRICE, REACH,
  FACE, PARTS, CREW, countOf, isFace, dockOf, feel, cargoUsed, buyCost, sellGain, maxBuy, repairCost, tradeIn, along, lengthOf, route, W, H,
} from './shared.js';
import { flag, icon, loadArt, portrait, shipPic, shipSvg, harbour, chartBase, PLACES } from './art.js';
import { Fight } from './battle.js';
import { LOOKS_LIST } from './looks.js';
import { leaving, forget, windowChanged, pageChanged } from './scenes.js';
import { SKINS, DYES, COATS } from './faces.js';
import { nextStep } from './guide.js';
import { play, soundOn, toggleSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n0 = (n) => Math.round(n).toLocaleString('en-US');
const G = Object.keys(GOODS);
const SEAT = 'rt.seat';
let S = null, ws, wait = 500, skew = 0, homeErr = '';
let ui = { open: null, sel: null, qty: 'max', who: null, chart: false };
let B = null, showFightUntil = 0;
const fight = new Fight($('fight'), (id) => send({ a: 'target', id }));

// ---- connection ----
const seat = () => { try { return JSON.parse(sessionStorage.getItem(SEAT)); } catch { return null; } };
let held = null; // a create or join pressed before the connection was ready
const send = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else if (m.a === 'create' || m.a === 'join') { held = m; toast('Connecting. One moment.'); } else toast('Not connected. Trying again.'); };
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => { wait = 500; const s = seat(); if (s) send({ a: 'rejoin', ...s }); else if (held) send(held); else home(); held = null; };
  ws.onmessage = (e) => receive(JSON.parse(e.data));
  ws.onclose = () => { if (S) toast('Connection lost. Trying again.'); setTimeout(connect, wait); wait = Math.min(5000, wait * 1.6); };
}
function receive(m) {
  if (m.k === 'seat') {
    const s = JSON.stringify({ code: m.code, token: m.token });
    sessionStorage.setItem(SEAT, s); localStorage.setItem(SEAT, s);
    history.replaceState(null, '', `?game=${m.code}`);
  } else if (m.k === 'gone') {
    sessionStorage.removeItem(SEAT); localStorage.removeItem(SEAT);
    S = null; B = null; homeErr = m.m; home();
  } else if (m.k === 'err') { if (m.m === 'You are not in a battle.') return; if (S) toast(m.m); // that click came just after the battle ended
    else { homeErr = m.m; home(); } }
  else if (m.k === 'state') { const before = S; skew = m.now - Date.now(); S = m; changed(before); render(); }
  else if (m.k === 'battle') {
    if (!B || B.id !== m.id) { ui.open = ui.sel = ui.who = null; play('bell'); banner(m.pvp ? 'Captain against captain' : 'Pirates', 'Click a ship to aim at it.', 2200); }
    B = m; showFightUntil = 0; fight.update(m); renderFight();
  } else if (m.k === 'won') { fight.events(m.ev); ended('Victory', `Salvaged ${n0(m.gold)} gold${m.crates ? ` and ${m.crates}` : ''}.`, 'win'); }
  else if (m.k === 'fled') ended('Slipped away', 'They could not keep up.', 'bell');
  else if (m.k === 'sunk') ended('Beaten', `You lost ${n0(m.gold)} gold and half your cargo. You washed up in ${PORTS[m.port].name}.`, 'lose');
}
function ended(title, text, sound) { const b = B; if (b) b.over = true; showFightUntil = Date.now() + 1900; play(sound); banner(title, text, 3000); setTimeout(() => { if (B === b) B = null; if (S) render(); }, 1900); }
function changed(old) {
  if (!old?.my || !S.my) return;
  if (S.my.port && !old.my.port) { ui.chart = false; ui.sel = null; play('bell'); }
  if (!S.my.port && old.my.port) { ui.open = null; ui.sel = null; }
  if (S.my.port && S.my.cash !== old.my.cash) play('coin');
  if (guide) track(old.my, S.my);
}
// The look is kept in this browser. Changing it loads the page again, and a running game carries on.
const asked = new URLSearchParams(location.search).get('look');
if (LOOKS_LIST[asked]) localStorage.setItem('rt.look', asked);
const look = LOOKS_LIST[localStorage.getItem('rt.look')] ? localStorage.getItem('rt.look') : 'real';
document.documentElement.dataset.look = look;
// ---- guided first trip ----
// It runs once for each browser. The trip is kept for this tab, so a reload does not lose it.
const newTrip = () => ({ paid: {}, made: null, trips: 0 });
let guide = localStorage.getItem('rt.guide') !== 'done', tip = null, trip;
try { trip = JSON.parse(sessionStorage.getItem('rt.trip')); } catch { /* start fresh */ }
trip ??= newTrip();
function track(old, now) {
  if (old.port && !now.port) trip.trips++;
  if (old.port && now.port) for (const g of G) {
    const d = (now.cargo[g] || 0) - (old.cargo[g] || 0), gold = old.cash - now.cash;
    if (d > 0 && gold > 0) { const p = (trip.paid[g] ??= [0, 0]); p[0] += d; p[1] += gold; }
    if (d < 0 && gold < 0) { const [n, sum] = trip.paid[g] || [1, GOODS[g].base]; trip.made = (trip.made || 0) - gold + (d * sum) / n; delete trip.paid[g]; }
  }
  sessionStorage.setItem('rt.trip', JSON.stringify(trip));
}
function guideStep() {
  if (!guide || S?.phase !== 'play') return null;
  return nextStep({ my: S.my, market: S.market, trip, screen: { fight: inFight(), chart: ui.chart, open: ui.open, sel: ui.sel, who: ui.who || ui.clash, waiting: meP().v?.held != null } });
}
function movePointer() {
  const box = $('pointer'), t = tip?.point && $('game').querySelector(tip.point), r = t?.getBoundingClientRect();
  // Only point at something the player can really see and press.
  box.hidden = !r || !r.width || t.disabled || $('banner').classList.contains('show');
  if (!box.hidden) box.style.transform = `translate(${r.left + r.width / 2 - 24}px, ${Math.max(0, r.top - 50)}px)`;
}
let toastT, bannerT;
function toast(t) { $('toast').textContent = t; $('toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('show'), 2600); }
function banner(h, t, ms) { $('banner').innerHTML = `<div><h2>${esc(h)}</h2><p>${esc(t)}</p></div>`; $('banner').classList.add('show'); clearTimeout(bannerT); bannerT = setTimeout(() => $('banner').classList.remove('show'), ms); }

// Replace a region only when its content changed, and never while a button is being pressed.
const painted = {};
let pressing = false, stale = false;
function paint(id, html) {
  if (painted[id] === html) return false;
  if (pressing) { stale = true; return false; }
  const el = $(id), act = document.activeElement, key = el.contains(act) && (act.dataset.do || act.dataset.ui), top = el.querySelector('.sheet,.logs')?.scrollTop;
  el.innerHTML = painted[id] = html;
  const box = el.querySelector('.sheet,.logs');
  if (box && top) box.scrollTop = top;
  if (key) [...el.querySelectorAll('[data-do],[data-ui]')].find((b) => (b.dataset.do || b.dataset.ui) === key)?.focus({ preventScroll: true });
  return true;
}
addEventListener('pointerdown', () => { pressing = true; });
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { pressing = false; if (stale) { stale = false; S ? render() : home(); if (B) renderFight(); } }, 0));
const btn = (m, text, { off = false, cls = '' } = {}) => `<button class="${cls}"${m.a === 'buy' || m.a === 'sell' ? ` data-${m.a}="${m.g}"` : ''} data-do="${esc(JSON.stringify(m))}" ${off ? 'disabled' : ''}>${text}</button>`;
const uib = (u, text, cls = '') => `<button class="${cls}" data-ui="${u}">${text}</button>`;

// ---- home and lobby ----
let make = { minutes: 20, bots: 1 }, dressing = false, codeText = '';
let face = localStorage.getItem('rt.face'); if (!isFace(face)) face = CREW[Math.floor(Math.random() * CREW.length)];
const setFace = (f) => { face = f; localStorage.setItem('rt.face', f); };
const TITLES = { body: 'Body', skin: 'Skin', hair: 'Hair', dye: 'Hair colour', beard: 'Beard', hat: 'Hat', mark: 'Marks', coat: 'Coat' };
// Choose a ready-made captain, or change one part at a time.
function dresser() {
  const now = face.split('-').map(Number), tint = { skin: (n) => SKINS[n], dye: (n) => DYES[n], coat: (n) => COATS[n][0] };
  return `<div class="sheet dresser"><div class="head"><h2>Your captain</h2>${uib('dress:done', 'Done', 'main')}</div>
    <div class="fit">${portrait(face)}<div class="parts">${PARTS.map((k, i) => `<span>${TITLES[k]}</span><button data-ui="part:${i}:-1" aria-label="${TITLES[k]}, back">&lt;</button><b>${tint[k] ? `<i class="swatch" style="background:${tint[k](now[i])}"></i>` : FACE[k][now[i]]}</b><button data-ui="part:${i}:1" aria-label="${TITLES[k]}, next">&gt;</button>`).join('')}</div></div>
    <div class="row">${uib('dress:surprise', 'Surprise me')}</div><h3>Ready-made captains</h3><div class="crew">${CREW.map((c, i) => `<button class="${c === face ? 'on' : ''}" data-ui="crew:${i}" aria-label="Captain ${i + 1}">${portrait(c)}</button>`).join('')}</div></div>`;
}
const page = (name) => { const other = name === 'home' ? 'game' : 'home'; if (!$(name).hidden) return; if (name === 'game') forget(); pageChanged($(other), $(name)); };
function home() {
  page('home');
  if (dressing) return paint('home', `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${chartBase()}</svg>${dresser()}`);
  const old = $('name')?.value ?? localStorage.getItem('rt.name') ?? '', code = $('code')?.value ?? (codeText || null) ?? new URLSearchParams(location.search).get('game') ?? '';
  let back; try { back = JSON.parse(localStorage.getItem(SEAT)); } catch { /* none */ }
  const pick = (key, list) => list.map(([v, t]) => uib(`make:${key}:${v}`, t, make[key] === v ? 'on' : '')).join('');
  if (paint('home', `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${chartBase()}</svg>
    <div class="sheet"><h1>Rival Tides</h1><p>Trade between eight harbours, fight pirates, and finish the year richer than your friends.</p>
    <section class="me"><button class="mug" data-ui="dress:open" aria-label="Change your captain">${portrait(face)}</button><div><label for="name">Your captain’s name</label><input id="name" maxlength="18" autocomplete="off">${uib('dress:open', 'Change your captain')}</div></section>
    <section><h3>Join a friend</h3><div class="row"><input id="code" maxlength="4" placeholder="Code" aria-label="Game code" autocomplete="off">${uib('join', 'Join game', 'main')}${back ? uib('back', `Return to game ${esc(back.code)}`) : ''}</div></section>
    <section><h3>Start a new game</h3><p class="quiet">Length</p><div class="row">${pick('minutes', [[10, '10 minutes'], [20, '20 minutes'], [40, '40 minutes']])}</div>
    <p class="quiet">Computer captains</p><div class="row">${pick('bots', [[0, 'None'], [1, '1'], [2, '2'], [3, '3']])}</div><div class="row" style="margin-top:14px">${uib('create', 'Create game', 'main')}</div></section>
    <section><h3>Look</h3><div class="row">${Object.entries(LOOKS_LIST).map(([k, t]) => uib(`look:${k}`, t, k === look ? 'on' : '')).join('')}</div></section>
    ${homeErr ? `<p class="up" role="alert" style="margin-top:12px">${esc(homeErr)}</p>` : ''}</div>`)) { $('name').value = old; $('code').value = code; }
}
function lobby() {
  const host = S.host === S.me;
  paint('home', `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${chartBase()}</svg>
    <div class="sheet"><p>Game code</p><h1 class="code">${S.code}</h1><p>Friends open this page and type the code. The game lasts ${S.minutes} minutes.</p><div class="row" style="margin-top:12px">${uib('copy', 'Copy invite link')}</div>
    <section><h3>Captains</h3>${S.players.map((p) => `<p class="who" style="padding:5px 0">${flag(p.flag)} ${esc(p.name)}${p.id === S.me ? ' (you)' : ''}${p.bot ? ' <span class="quiet">computer</span>' : ''}${p.on ? '' : ' <span class="quiet">offline</span>'}</p>`).join('')}</section>
    <section class="row">${host ? btn({ a: 'start' }, 'Start the year', { cls: 'main' }) : '<p>Waiting for the host to start.</p>'}${btn({ a: 'quit' }, 'Leave')}</section></div>`);
}

// ---- game screens ----
function render() {
  if (!S) return home();
  if (S.phase === 'lobby') { page('home'); return lobby(); }
  page('game');
  renderTop(); renderLeft(); renderRight(); renderStage();
}
const inFight = () => B && (!B.over || Date.now() < showFightUntil);
function renderTop() {
  const left = Math.max(0, S.end - (Date.now() + skew)), day = Math.min(28, 1 + Math.floor((((S.end - S.t0 - left) / (S.end - S.t0)) * 12 % 1) * 28));
  paint('top', `<strong class="code">${S.code}</strong>${uib('copy', 'Invite')}${uib('sound', soundOn() ? 'Sound' : 'Muted')}${uib('leave', ui.leaving ? 'Sure?' : 'Leave')}`);
  // The log is painted here because its tab carries the date.
  tip = guideStep();
  paint('log', `<div class="date">${S.phase === 'over' ? 'New Year’s Eve' : `${day} ${MONTHS[S.month]}`} <span class="num">${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')} left</span></div>${tip ? `<div class="logs guide" role="status"><p>${esc(tip.text)}</p>${uib('guideOff', tip.done ? 'Got it' : 'Skip the guide')}</div>` : `<div class="logs">${[...S.my.log].reverse().map((l) => `<p>${esc(l.text)}</p>`).join('') || '<p>Your voyage begins.</p>'}</div>`}${sign()}`);
}
// The wooden sign at the bottom right always holds the next big step.
function sign() {
  if (S.phase === 'over') return '';
  const v = meP().v, f = inFight();
  if (f) return btn({ a: 'flee' }, B.fleeing ? 'Running' : 'Flee', { cls: 'sign3', off: B.fleeing || B.over });
  if (!S.my.port) return btn({ a: 'hold' }, v?.held != null ? 'Sail on' : 'Wait here', { cls: 'sign3' });
  return uib('chart', ui.chart ? 'Return to port' : 'Set sail', 'sign3');
}
const meP = () => S.players.find((p) => p.id === S.me);
function renderLeft() {
  const m = S.my, p = meP(), sh = SHIPS[m.ship], used = cargoUsed(m), hull = B && !B.over ? B.units.find((u) => u.id === B.me)?.hull ?? m.hull : m.hull;
  const bar = (label, n, max, cls) => `<div class="gauge"><span>${label}</span><span>${n} / ${max}</span><div class="bar"><i class="${cls}" style="width:${Math.min(100, (100 * n) / max)}%"></i></div></div>`;
  paint('left', `<div class="name">${esc(p.name)}</div>${portrait(p.face)}<div class="purse"><dl><dt>Cash</dt><dd>${n0(m.cash)}</dd><dt>Bank</dt><dd>${n0(m.bank)}</dd><dt>Debt</dt><dd class="${m.debt ? 'up' : ''}">${n0(m.debt)}</dd></dl>
    ${bar('Hull', hull, sh.hull, hull / sh.hull < 0.35 ? 'low' : '')}${bar('Cargo', used, sh.cargo, 'hold')}
    ${[['orders', 'Orders'], ['notes', 'Prices'], ['cargo', 'Cargo'], ['ship', 'Ship']].map(([k, t]) => uib(`open:${k}`, t)).join('')}${uib('guideOn', 'Guide')}</div>`);
}
const doing = (q) => (!q.on ? 'offline' : q.fighting ? 'in battle' : q.port ? `in ${PORTS[q.port].name}` : q.v ? `sailing to ${PORTS[q.v.to].name}` : '');
function renderRight() {
  const list = [...S.players].sort((a, b) => b.worth - a.worth);
  paint('ranks', `<h3>Richest captains</h3>${list.map((q, i) => `<button class="rank ${q.id === S.me ? 'me' : ''}" data-ui="who:${q.id}"><span>${i + 1}</span>${flag(q.flag)}<span>${esc(q.name)}<small>${doing(q)}${q.pact ? ' · pact' : q.asking ? ' · offers a pact' : ''}${q.bounty ? ` · ${n0(q.bounty)} bounty` : ''}</small></span><span class="num">${n0(q.worth)}</span></button>`).join('')}`);
  paint('talk', `<div>${S.chat.map((c) => { const q = S.players.find((x) => x.id === c.from); return c.from ? `<p><strong>${esc(q?.name || 'Captain')}:</strong> ${esc(c.text)}</p>` : `<p class="sys">${esc(c.text)}</p>`; }).join('')}</div>`);
}
let tracked = '';
function renderStage() {
  const f = inFight();
  if (f) return renderFight();
  const chart = !S.my.port || ui.chart, enter = pressing ? null : leaving(chart ? 'map' : `port:${S.my.port}`, myPos());
  $('fight').hidden = true; $('scene').hidden = false;
  if (chart) renderChart();
  else {
    tracked = '';
    const here = S.players.filter((q) => q.port === S.my.port).sort((a, b) => (b.id === S.me) - (a.id === S.me));
    paint('scene', harbour(S.my.port, here.map((q) => ({ ship: q.ship, flag: q.flag, label: q.id === S.me ? 'You' : esc(q.name) })), $('stage').clientWidth / $('stage').clientHeight > W / H));
  }
  renderHud(chart); enter?.();
  const old = $('panel').innerHTML ? $('panel').cloneNode(true) : null;
  renderPanel(chart);
  if (!pressing) windowChanged($('panel').innerHTML ? [S.phase === 'over', ui.who, ui.clash, ui.open, ui.sel].join() : '', old);
}
function renderHud(chart) {
  const m = S.my, v = meP().v, held = v && v.held != null;
  if (S.phase === 'over') return paint('hud', '');
  if (chart) return paint('hud', `<div class="hint">${m.port ? 'Pick a harbour to sail to.' : `${held ? 'Waiting at sea.' : `Sailing to ${PORTS[v.to].name}.`} Pick a harbour to change course, or a nearby ship to attack it.`}</div>`);
  const first = !m.log.some((l) => /^(Sold|Beaten)/.test(l.text));
  paint('hud', `<div class="hang">${PORTS[m.port].name}</div>${first && !guide ? '<div class="hint tip">Buy something cheap at the market. Then set sail and sell it where it costs more.</div>' : ''}`);
}
function renderChart() {
  const m = S.my, v = meP().v;
  const ports = Object.entries(PORTS).map(([id, p]) => {
    const d = dockOf(id), jobs = S.contracts.filter((c) => c.to === id).length, ev = S.events.find((e) => e.port === id);
    const tag = [ev && `${GOODS[ev.g].name} ${ev.mult > 1 ? 'expensive' : 'cheap'}`, jobs && `${jobs} order${jobs > 1 ? 's' : ''}`, S.ban === id && 'no rum'].filter(Boolean).join(' · ');
    return `<g class="port" role="button" tabindex="0" data-ui="sel:${id}" aria-label="${p.name}"><circle cx="${p.x}" cy="${p.y}" r="${p.r}" style="fill:transparent;stroke:none"/>${ui.sel === id ? `<rect class="ring" x="${(d.x - 13).toFixed(1)}" y="${(d.y - 13).toFixed(1)}" width="26" height="26"/>` : ''}<rect x="${(d.x - 6).toFixed(1)}" y="${(d.y - 6).toFixed(1)}" width="12" height="12"/><text x="${p.x}" y="${p.y + 4}">${p.name}</text>${tag ? `<text class="tag" x="${p.x}" y="${p.y + 21}">${tag}</text>` : ''}</g>`;
  }).join('');
  const line = (pts) => `<path class="track" d="M${pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L')}"/>`;
  const plan = ui.sel && ui.sel !== m.port ? line(route(m.port ? dockOf(m.port) : myPos(), dockOf(ui.sel))) : v ? line(v.pts) : '';
  const html = `<svg viewBox="0 0 ${W} ${H}">${chartBase()}<g id="track"></g><g>${ports}</g><g id="clash"></g><g id="ships"></g></svg>`;
  // The plan changes every frame while sailing, so it is painted apart from the ports.
  if (paint('scene', html)) { tracked = ''; painted.clash = ''; }
  if ($('track') && tracked !== plan) { $('track').innerHTML = plan; tracked = plan; }
  const at = S.battles.map((b) => `<g class="clash" data-ui="clash:${b.id}" role="button" aria-label="Battle"><circle cx="${b.pos.x.toFixed(0)}" cy="${b.pos.y.toFixed(0)}" r="19" fill="#fff" stroke="#b83323" stroke-width="3"/><path d="M${b.pos.x - 9} ${b.pos.y - 9}l18 18m0 -18l-18 18" stroke="#b83323" stroke-width="4"/><text x="${b.pos.x}" y="${b.pos.y + 35}">Battle</text></g>`).join('');
  paint('clash', at);
  moveShips();
}
const posOf = (q) => { const v = q.v; return v ? along(v.pts, v.held ?? Math.min(1, (Date.now() + skew - v.start) / v.dur)) : dockOf(q.port); };
const myPos = () => posOf(meP());
function moveShips() {
  const box = $('ships');
  if (!box) return;
  const out = S.players.filter((q) => q.v || (q.id === S.me && q.port)), key = out.map((q) => `${q.id}${q.ship}`).join();
  if (box.dataset.key !== key) {
    if (pressing) return;
    box.dataset.key = key;
    box.innerHTML = out.map((q) => `<g class="sailor" data-ui="who:${q.id}" role="button" aria-label="${esc(q.name)}"><g class="turn">${shipSvg(q.ship, q.flag, true)}</g><text y="34">${q.id === S.me ? 'You' : esc(q.name)}</text></g>`).join('');
  }
  out.forEach((q, i) => { const p = posOf(q), g = box.children[i]; g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(.5)`); g.firstChild.setAttribute('transform', p.left ? 'scale(-1 1)' : ''); });
}

function renderPanel(chart) {
  $('panel').classList.toggle('side', S.phase !== 'over' && (!!ui.who || !!ui.clash || (chart && !!ui.sel && !ui.open)));
  if (S.phase === 'over') return paint('panel', results());
  if (ui.who) { const h = captain(); if (h) return paint('panel', h); }
  if (ui.clash) { const h = clash(); if (h) return paint('panel', h); ui.clash = null; }
  if (OWN[ui.open]) return paint('panel', sheet(...OWN[ui.open]()));
  if (chart && ui.sel) return paint('panel', harbourCard());
  if (!chart && ui.open) return paint('panel', keeper(ui.open));
  paint('panel', '');
}
const sheet = (title, body) => `<div class="sheet" role="dialog" aria-label="${title}"><div class="head"><h2>${title}</h2>${uib('close', 'Close')}</div>${body}</div>`;
// Shops open with the keeper's portrait and a greeting, above the business itself.
const HELLO = { market: 'Everything has a price, captain. Mine changes.', tavern: 'Sit down. Sailors talk more when someone else is paying.', governor: 'I need goods, and I need them before anyone else does.', yard: 'She floats now. Let us keep it that way.', bank: 'Pirates have never robbed this bank. They bank here too.', lender: 'I never forget a face, or a sum.', store: 'Dry, locked, and the rats are friendly.' };
const keeper = (k) => `<div class="stack"><div class="sheet talk">${portrait(k)}<div><h2>${PLACES[k]}</h2><p>${HELLO[k]}</p></div>${uib('close', 'Leave')}</div><div class="sheet" role="dialog" aria-label="${PLACES[k]}">${PANELS[k]()}</div></div>`;
const OWN = {
  notes: () => ['Prices', notes()],
  orders: () => ['Orders', S.contracts.map((c) => `<div class="offer"><div><strong class="up">${c.n} ${GOODS[c.g].name.toLowerCase()} to ${PORTS[c.to].name}</strong><div>Pays ${n0(c.pay)}. ${ends(c.ends)} You have ${S.my.cargo[c.g] || 0}.</div></div></div>`).join('') + '<p>Hand goods over at the governor’s house in that harbour. The first captain there gets paid.</p>'],
  cargo: () => ['Cargo', `<dl class="big">${G.filter((g) => S.my.cargo[g]).map((g) => `<dt class="good">${icon(g)}${GOODS[g].name}</dt><dd>${S.my.cargo[g]}</dd>`).join('') || '<dt>No goods on board.</dt><dd></dd>'}<dt>Cannons (2 spaces each)</dt><dd>${S.my.guns}</dd><dt>Space used</dt><dd>${cargoUsed(S.my)} of ${SHIPS[S.my.ship].cargo}</dd></dl>`],
  ship: () => { const x = SHIPS[S.my.ship]; return [x.name, `${shipPic(S.my.ship, meP().flag)}<dl class="big"><dt>Hull</dt><dd>${S.my.hull} of ${x.hull}</dd><dt>Cannons</dt><dd>${S.my.guns} of ${x.guns}</dd><dt>Fire pots</dt><dd>${S.my.pot}</dd><dt>Chain shot</dt><dd>${S.my.chain}</dd><dt>Speed</dt><dd>${x.speed}</dd></dl>`]; },
};
const steps = (a, max) => [1000, 10000, 100000].filter((n) => n < max).map((n) => btn({ a, n }, n0(n))).join('') + btn({ a, n: Math.floor(max) }, `All ${n0(max)}`, { off: max < 1 });
const bestElsewhere = (g) => Object.entries(S.my.seen).filter(([p]) => p !== S.my.port).map(([p, s]) => [s.prices[g], p, s.m]).sort((a, b) => b[0] - a[0])[0];

const PANELS = {
  market() {
    const m = S.my, room = SHIPS[m.ship].cargo - cargoUsed(m), q = ui.qty;
    return `<div class="group" role="group" aria-label="Amount">${[1, 10, 50, 'max'].map((n) => uib(`qty:${n}`, n === 'max' ? 'As many as possible' : n, q === n ? 'on' : '')).join('')}</div>
      <table><tr><th>Goods</th><th class="num">Price</th><th class="num">You have</th><th class="wide">Best seen elsewhere</th><th></th><th></th></tr>${G.map((g) => {
    const price = S.market[g], k = feel(g, price), most = maxBuy(price, m.cash, room), have = m.cargo[g] || 0, b = q === 'max' ? most : q, s = q === 'max' ? have : q, far = bestElsewhere(g);
    return `<tr><td><div class="good">${icon(g)}<div>${GOODS[g].name}<small class="${k < 0.8 ? 'down' : k > 1.25 ? 'up' : ''}">${k < 0.8 ? 'cheap<span class="wide"> here</span>' : k > 1.25 ? 'expensive<span class="wide"> here</span>' : 'usual<span class="wide"> price</span>'}</small></div></div></td><td class="num">${n0(price)}</td><td class="num">${have || ''}</td><td class="wide">${far ? `${n0(far[0])}<small>${PORTS[far[1]].name}, ${MONTHS[far[2]].slice(0, 3)}</small>` : '<span class="quiet">not seen yet</span>'}</td><td>${btn({ a: 'buy', g, n: b }, b > 0 ? `Buy ${b}<small>${n0(buyCost(price, b))}</small>` : 'Buy', { off: b < 1 || b > most })}</td><td>${btn({ a: 'sell', g, n: s }, s > 0 ? `Sell ${s}<small>${n0(sellGain(price, s))}</small>` : 'Sell', { off: s < 1 || s > have })}</td></tr>`;
  }).join('')}</table><p class="quiet">Buying a lot raises the price for everyone. Selling a lot lowers it.${S.ban === S.my.port ? ' Customs here seizes any black rum you bring in this month.' : ''}</p>`;
  },
  tavern: () => `<p>Buy a round for ${ROUND_PRICE} gold and the sailors will tell you something true about prices.</p><div class="group">${btn({ a: 'round' }, 'Buy a round', { cls: 'main', off: S.my.cash < ROUND_PRICE })}</div><h3>What you have heard</h3>${tips()}`,
  governor: () => `<p>Anyone can fill these orders. The first captain to deliver gets paid.</p>${S.contracts.map((c) => { const have = S.my.cargo[c.g] || 0, here = c.to === S.my.port; return `<div class="offer"><div><strong>${c.n} ${GOODS[c.g].name.toLowerCase()} to ${PORTS[c.to].name}</strong><div class="quiet">Pays ${n0(c.pay)}. ${ends(c.ends)} You have ${have}.</div></div>${btn({ a: 'deliver', id: c.id }, 'Deliver', { off: !here || have < c.n })}</div>`; }).join('')}`,
  yard() {
    const m = S.my, fix = repairCost(m), old = Math.max(0, tradeIn(m) - fix);
    return `<div class="offer"><div><strong>Repairs</strong><div class="quiet">${fix ? `Hull ${m.hull} of ${SHIPS[m.ship].hull}.` : 'Your hull is sound.'}</div></div>${btn({ a: 'repair' }, fix ? `Repair for ${n0(fix)}` : 'Repair', { off: !fix || fix > m.cash })}</div>
      ${Object.entries(ARMS).map(([k, a]) => { const have = k === 'gun' ? m.guns : m[k], cap = k === 'gun' ? SHIPS[m.ship].guns : MAX_AMMO, left = cap - have; return `<div class="offer"><div><strong>${a.name}</strong> <span class="quiet">${have} of ${cap}</span><div class="quiet">${a.note} ${n0(a.price)} each.</div></div><div class="group">${[1, 5].map((n) => btn({ a: 'arm', k, n }, `Buy ${n}`, { off: n > left || n * a.price > m.cash })).join('')}</div></div>`; }).join('')}
      <h3>Ships for sale</h3><p class="quiet">Your ${SHIPS[m.ship].name.toLowerCase()} is worth ${n0(old)} in trade. Prices below include that.</p><div class="fleet">${Object.entries(SHIPS).filter(([s]) => s !== m.ship).map(([s, x]) => { const c = x.price - old; return `<div>${shipPic(s)}<strong>${x.name}</strong><span class="quiet">Hold ${x.cargo}, up to ${x.guns} cannons, hull ${x.hull}, speed ${x.speed}</span>${btn({ a: 'ship', s }, c < 0 ? `Trade, get ${n0(-c)}` : `Buy for ${n0(c)}`, { off: c > m.cash })}</div>`; }).join('')}</div>`;
  },
  bank: () => `<p>Gold in the bank cannot be plundered, and earns 1.5% each month.</p><div class="offer"><div><strong>Put in</strong><div class="quiet">You carry ${n0(S.my.cash)}.</div></div><div class="group">${steps('deposit', S.my.cash)}</div></div><div class="offer"><div><strong>Take out</strong><div class="quiet">The bank holds ${n0(S.my.bank)}.</div></div><div class="group">${steps('withdraw', S.my.bank)}</div></div>`,
  lender: () => `<p>Debt grows by 6% each month. The more you own, the more you can borrow.</p><div class="offer"><div><strong>Borrow</strong><div class="quiet">Up to ${n0(S.my.credit)}.</div></div><div class="group">${steps('borrow', S.my.credit)}</div></div><div class="offer"><div><strong>Repay</strong><div class="quiet">You owe ${n0(S.my.debt)}.</div></div><div class="group">${steps('repay', Math.min(S.my.debt, S.my.cash))}</div></div>`,
  store() {
    const m = S.my, st = m.store[m.port];
    if (!st) return `<p>Keep up to ${STORE_CAP} crates here, safe from pirates and rivals.</p><div class="group">${btn({ a: 'rent' }, `Buy for ${n0(STORE_PRICE)}`, { cls: 'main', off: m.cash < STORE_PRICE })}</div>`;
    const used = Object.values(st).reduce((a, b) => a + b, 0), room = SHIPS[m.ship].cargo - cargoUsed(m);
    return `<p>${used} of ${STORE_CAP} crates stored.</p><table><tr><th>Goods</th><th class="num">On ship</th><th class="num">Stored</th><th></th><th></th></tr>${G.map((g) => { const a = m.cargo[g] || 0, b = st[g] || 0, i = Math.min(a, STORE_CAP - used), o = Math.min(b, room); return `<tr><td><div class="good">${icon(g)}${GOODS[g].name}</div></td><td class="num">${a || ''}</td><td class="num">${b || ''}</td><td>${btn({ a: 'stow', g, n: i }, i ? `Store ${i}` : 'Store', { off: !i })}</td><td>${btn({ a: 'fetch', g, n: o }, o ? `Load ${o}` : 'Load', { off: !o })}</td></tr>`; }).join('')}</table>`;
  },
};
const ends = (t) => { const s = Math.max(0, Math.round((t - Date.now() - skew) / 5000) * 5); return s > 60 ? `Open for about ${Math.round(s / 60)} min.` : `Open for ${s} seconds.`; };
const tips = () => (S.my.tips.length ? S.my.tips.filter((t) => t.m >= S.month).map((t) => `<p>${esc(t.text)}</p>`).join('') : '<p class="quiet">Nothing yet.</p>');
function notes() {
  const seen = Object.entries(S.my.seen);
  return `<p class="quiet">Prices from your last visit to each harbour.</p><div style="overflow:auto"><table><tr><th>Harbour</th>${G.map((g) => `<th class="num">${GOODS[g].name}</th>`).join('')}</tr>${seen.map(([p, s]) => `<tr><td>${PORTS[p].name}<small>${MONTHS[s.m]}</small></td>${G.map((g) => { const k = feel(g, s.prices[g]); return `<td class="num ${k < 0.8 ? 'down' : k > 1.25 ? 'up' : ''}">${n0(s.prices[g])}</td>`; }).join('')}</tr>`).join('')}</table></div><h3>Tavern talk</h3>${tips()}`;
}
function harbourCard() {
  const id = ui.sel, m = S.my, p = PORTS[id], s = m.seen[id], secs = lengthOf(route(m.port ? dockOf(m.port) : myPos(), dockOf(id))) / (45 * SHIPS[m.ship].speed), jobs = S.contracts.filter((c) => c.to === id);
  const cargo = G.filter((g) => m.cargo[g]);
  return sheet(p.name, `<p>${id === m.port ? 'You are here.' : `About ${Math.max(1, Math.round(secs / 2) * 2)} seconds away.`} ${p.has.map((h) => PLACES[h]).join(', ')}.</p>${S.ban === id && m.cargo.rum ? '<p class="up">Your black rum will be seized here.</p>' : ''}
    ${id === m.port ? '' : btn({ a: 'sail', to: id }, m.port ? 'Sail here' : 'Change course', { cls: 'main' })}
    ${jobs.map((c) => `<p><strong>Wanted:</strong> ${c.n} ${GOODS[c.g].name.toLowerCase()}, pays ${n0(c.pay)}</p>`).join('')}
    ${s ? `<table><tr><th>Seen in ${MONTHS[s.m]}</th><th class="num">Price</th></tr>${(cargo.length ? cargo : G).map((g) => `<tr><td>${GOODS[g].name}</td><td class="num">${n0(s.prices[g])}</td></tr>`).join('')}</table>` : '<p class="quiet">You have not seen the prices here yet.</p>'}`);
}
function captain() {
  const q = S.players.find((x) => x.id === ui.who);
  if (!q) return '';
  const m = S.my, x = SHIPS[q.ship], me = q.id === S.me, now = Date.now() + skew;
  const near = !m.port && q.v && Math.hypot(posOf(q).x - myPos().x, posOf(q).y - myPos().y) <= REACH, truce = q.safe > now || meP().safe > now;
  const why = q.pact ? 'You have a pact.' : m.port ? 'You must be at sea to attack.' : !q.v ? 'They are in port.' : q.fighting ? 'They are already in a battle.' : !near ? 'Too far away to attack.' : truce ? 'Under truce for a moment.' : '';
  const sums = [500, 5000, 50000].filter((n) => n <= m.cash);
  return sheet(esc(q.name), `<div class="who">${portrait(q.face)}${flag(q.flag)} ${x.name}${q.bot ? ', computer captain' : ''}</div>${shipPic(q.ship, q.flag)}<p>Worth ${n0(q.worth)}. Ships sunk: ${q.sunk}.${q.bounty ? ` Bounty: ${n0(q.bounty)}.` : ''}</p>
    ${me ? '' : `${why ? `<p class="quiet">${why}</p>` : ''}<div class="group">${btn({ a: 'attack', id: q.id }, 'Attack', { cls: 'main', off: !!why })}${q.bot ? '' : btn({ a: 'pact', id: q.id }, q.pact ? 'Break pact' : q.asking ? 'Accept pact' : q.asked ? 'Withdraw offer' : 'Offer a pact')}</div>
    <h3>Put a bounty on them</h3><div class="group">${sums.map((n) => btn({ a: 'bounty', id: q.id, n }, n0(n))).join('') || '<p class="quiet">You need 500 gold.</p>'}</div>
    ${m.port && q.port === m.port && sums.length ? `<h3>Give gold</h3><div class="group">${sums.map((n) => btn({ a: 'gift', id: q.id, n }, n0(n))).join('')}</div>` : ''}`}`);
}
function clash() {
  const b = S.battles.find((x) => x.id === ui.clash);
  if (!b) return '';
  const near = !S.my.port && Math.hypot(b.pos.x - myPos().x, b.pos.y - myPos().y) <= REACH, side = (s) => b.units.filter((u) => u.side === s).map((u) => esc(u.name)).join(', ');
  return sheet('Battle', `<p><strong>${side(0)}</strong> against <strong>${side(1)}</strong></p>${near ? '' : '<p class="quiet">Sail closer to join in.</p>'}<div class="group">${btn({ a: 'aid', id: b.id, side: 0 }, `Help ${esc(b.units.find((u) => u.side === 0 && u.pid)?.name || 'them')}`, { off: !near })}${b.pvp ? btn({ a: 'aid', id: b.id, side: 1 }, `Help ${esc(b.units.find((u) => u.side === 1)?.name || 'them')}`, { off: !near }) : ''}</div><p class="quiet">The winners share the loot by damage done.</p>`);
}
function results() {
  return `<div class="sheet"><h2>The year is over</h2><table><tr><th></th><th>Captain</th><th class="num">Worth</th><th class="num">Voyages</th><th class="num">Ships sunk</th></tr>${S.final.map((f, i) => { const q = S.players.find((x) => x.id === f.id); return `<tr><td>${i + 1}</td><td><span class="who">${flag(q.flag)} ${esc(q.name)}</span></td><td class="num">${n0(f.worth)}</td><td class="num">${f.trips}</td><td class="num">${f.sunk}</td></tr>`; }).join('')}</table><div class="group">${btn({ a: 'quit' }, 'Back to the start', { cls: 'main' })}</div></div>`;
}
function renderFight() {
  if (!inFight()) return;
  const enter = leaving('fight', myPos());
  $('fight').hidden = false; $('scene').hidden = true;
  if (enter) { fight.near = meP()?.v?.to; fight.draw(); enter(); windowChanged('', null); }
  paint('panel', '');
  const over = B.over, early = B.now - B.begun < 2500;
  paint('hud', over ? '' : `<div class="group">${btn({ a: 'special', k: 'pot' }, `Fire pot<span class="wide">, burns all</span> (${B.pot})`, { cls: 'big', off: !B.pot || !B.ready || early })}${btn({ a: 'special', k: 'chain' }, `Chain shot<span class="wide">, slows one</span> (${B.chain})`, { cls: 'big', off: !B.chain || !B.ready || early })}</div>
    <div class="group">${B.units.filter((u) => u.side !== B.side && u.state === 'up').map((u) => btn({ a: 'target', id: u.id }, `Aim: ${esc(u.name)}`, { cls: B.target === u.id ? 'on' : '' })).join('')}</div>`);
  if (S) { renderLeft(); renderTop(); }
}

// ---- input ----
const UI = {
  look: (k) => { localStorage.setItem('rt.look', k); const u = new URL(location.href); u.searchParams.delete('look'); location.replace(u); },
  guideOn: () => { guide = true; trip = newTrip(); ui.qty = 'max'; sessionStorage.removeItem('rt.trip'); }, guideOff: () => { guide = false; localStorage.setItem('rt.guide', 'done'); },
  open: (k) => { ui.open = ui.open === k ? null : k; ui.who = ui.clash = null; }, close: () => { ui.open = ui.sel = ui.who = ui.clash = null; },
  sel: (id) => { ui.sel = id; ui.who = ui.clash = ui.open = null; }, who: (id) => { ui.who = Number(id); ui.clash = null; }, clash: (id) => { ui.clash = Number(id); ui.who = null; },
  qty: (n) => { ui.qty = n === 'max' ? n : Number(n); }, chart: () => { ui.clash = null; ui.chart = !ui.chart; ui.open = ui.sel = ui.who = null; }, sound: toggleSound,
  dress: (k) => { if (k === 'open') { saveName(); codeText = $('code').value; dressing = true; } else if (k === 'done') dressing = false; else setFace(PARTS.map((p) => (p === 'beard' && Math.random() < 0.5 ? 0 : Math.floor(Math.random() * countOf(p)))).join('-')); },
  part: (i, d) => { const f = face.split('-').map(Number), n = countOf(PARTS[i]); f[i] = (f[i] + Number(d) + n) % n; setFace(f.join('-')); }, crew: (i) => setFace(CREW[i]),
  make: (k, v) => { make[k] = Number(v); }, back: () => { const s = localStorage.getItem(SEAT); if (s) { sessionStorage.setItem(SEAT, s); send({ a: 'rejoin', ...JSON.parse(s) }); } },
  create: () => { saveName(); send({ a: 'create', name: $('name').value, face, ...make }); }, join: () => { saveName(); send({ a: 'join', name: $('name').value, face, code: $('code').value.trim() }); },
  copy: async () => { const url = `${location.origin}/?game=${S.code}`; try { await navigator.clipboard.writeText(url); toast('Invite link copied.'); } catch { toast(url); } },
  leave: () => { if (ui.leaving) { ui.leaving = false; send({ a: 'quit' }); } else { ui.leaving = true; setTimeout(() => { ui.leaving = false; if (S) renderTop(); }, 3000); } },
};
const saveName = () => localStorage.setItem('rt.name', $('name').value);
function press(el) {
  if (el.dataset.do) { const m = JSON.parse(el.dataset.do); send(m); if (m.a === 'sail') ui.sel = null; if (m.a === 'aid') ui.clash = null; return; }
  const [k, ...rest] = el.dataset.ui.split(':');
  UI[k](...rest);
  setTimeout(() => (S ? render() : home()), 0);
}
document.addEventListener('click', (e) => { const el = e.target.closest('[data-do],[data-ui]'); if (el && !el.disabled) press(el); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && S) { UI.close(); render(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('g[data-ui]')) { e.preventDefault(); press(e.target); }
  if (e.key === 'Enter' && e.target.id === 'code') UI.join();
});
$('chat').addEventListener('submit', (e) => { e.preventDefault(); const t = $('chatText').value.trim(); if (t) send({ a: 'chat', text: t }); $('chatText').value = ''; });

(function loop() {
  if (S?.phase === 'play' || S?.phase === 'over') { if (inFight()) { fight.near = meP()?.v?.to; fight.draw(); } else if (!$('scene').hidden) moveShips(); }
  movePointer();
  requestAnimationFrame(loop);
})();
setInterval(() => { if (S?.phase === 'play') renderTop(); }, 500);
await Promise.all([loadArt(look), document.fonts.load('20px "Rival Tides Pixel"')]);
home(); connect();
