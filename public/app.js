import {
  GOODS, PORTS, SHIPS, ARMS, MONTHS, MAX_AMMO, STORE_PRICE, STORE_CAP, ROUND_PRICE, REACH,
  FACE, PARTS, CREW, countOf, isFace, dockOf, feel, cargoUsed, buyCost, sellGain, maxBuy, repairCost, tradeIn, along, lengthOf, route, W, H,
} from './shared.js';
import { flag, icon, loadArt, portrait, shipPic, shipSvg, harbour, chartBase, PLACES } from './art.js';
import { Fight } from './battle.js';
import { LOOKS_LIST } from './looks.js';
import { leaving, forget, windowChanged, pageChanged } from './scenes.js';
import { SKINS, DYES, COATS } from './faces.js';
import { nextStep, jobHere } from './guide.js';
import { play, soundLevel, toggleSound, setScene } from './sound.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n0 = (n) => Math.round(n).toLocaleString('en-US');
const G = Object.keys(GOODS);
const SEAT = 'rt.seat';
let S = null, ws, wait = 500, skew = 0, homeErr = '';
const touch = matchMedia('(pointer:coarse)');
let ui = { open: null, sel: null, qty: 'max', who: null, chart: false };
let B = null, showFightUntil = 0, paid = 0;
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
    course = null; // tell the server again after a lost connection
    if (S && S.code !== m.code) { S = B = null; ui = { ...ui, open: null, sel: null, who: null, clash: null, chart: false }; $('banner').classList.remove('show'); }
    const s = JSON.stringify({ code: m.code, token: m.token });
    sessionStorage.setItem(SEAT, s); localStorage.setItem(SEAT, s);
    history.replaceState(null, '', `?game=${m.code}`);
  } else if (m.k === 'gone') {
    const s = seat(); sessionStorage.removeItem(SEAT);
    if (m.back && s) localStorage.setItem(SEAT, JSON.stringify({ ...s, left: true })); else localStorage.removeItem(SEAT);
    S = null; B = null; homeErr = m.m; home();
  } else if (m.k === 'err') { if (m.m === 'You are not in a battle.') return; if (S) toast(m.m); // that click came just after the battle ended
    else { homeErr = m.m; home(); } }
  else if (m.k === 'state') { const before = S; skew = m.now - Date.now(); S = m; changed(before); render(); }
  else if (m.k === 'battle') {
    if (!B || B.id !== m.id) { ui.open = ui.sel = ui.who = null; ui.tab = ''; play('alarm'); banner(m.pvp ? 'Captain against captain' : 'Pirates', words('Click a ship to aim at it.'), 2200); }
    B = m; showFightUntil = 0; setScene('battle', S?.month === 11); fight.update(m); renderFight();
    for (const e of m.ev) if (e.u === m.me) {
      if (e.t === 'caught') { banner('Caught!', 'They kept up with you. Fight on, or flee again.', 2200); play('caught'); }
      if (e.t === 'repelled') { banner('Thrown back', 'Boarding failed, and your hull took damage.', 2200); play('hit'); play('caught'); }
      if (e.t === 'boarded') { banner(`Boarded ${e.name}`, e.n ? `Your crew grabbed ${e.n} ${GOODS[e.g].name.toLowerCase()}.` : 'The ship is yours to plunder.', 2200); play('board'); }
    }
  } else if (m.k === 'won') { fight.events(m.ev); ended('Victory', `Salvaged ${n0(m.gold)} gold${m.crates ? ` and ${m.crates}` : ''}.`, 'win'); }
  else if (m.k === 'fled') ended('Slipped away', 'They could not keep up.', 'bell');
  else if (m.k === 'sunk') ended('Beaten', `You lost ${n0(m.gold)} gold and half your cargo. You washed up in ${PORTS[m.port].name}.`, 'lose');
}
function ended(title, text, sound) { const b = B; coach = false; localStorage.setItem('rt.fought', '1'); if (b) b.over = true; showFightUntil = Date.now() + 1900; play(sound); banner(title, text, 3000); setTimeout(() => { if (B === b) B = null; if (S) render(); }, 1900); }
function changed(old) {
  if (S.phase === 'over') B = null; // the year can end in the middle of a battle
  if (!old?.my || !S.my) return;
  if (S.phase === 'over' && old.phase === 'play') { $('banner').classList.remove('show'); ui.open = ui.who = ui.clash = ui.sel = null; play(wonYear() ? 'victory' : 'defeat'); ui.tab = ''; return; }
  if (S.month !== old.month && S.month === 11 && old.phase === 'play') {
    const top = S.players.length > 1 && S.players.reduce((a, q) => (q.bounty > a.bounty ? q : a)), text = `Every governor’s task pays double.${top ? ` There is a bounty on ${top.id === S.me ? 'you' : top.name}.` : ''}`;
    play('gong'); if (inFight()) toast(`The last month. ${text}`); else banner('The last month', text, 3600);
  }
  if (S.my.port && !old.my.port) { ui.chart = false; ui.sel = null; play('bell'); }
  if (!S.my.port && old.my.port) { ui.open = null; ui.sel = null; play('sails'); }
  if (S.my.port && S.my.cash !== old.my.cash) play(S.my.cash < old.my.cash ? 'pay' : Date.now() - paid < 1500 ? 'order' : 'coin');
  if (S.chat.at(-1)?.from && S.chat.at(-1).from !== S.me && JSON.stringify(S.chat.at(-1)) !== JSON.stringify(old.chat.at(-1))) play('chat');
  if (old.my.task && !S.my.task && S.my.orders === old.my.orders && old.my.task.ends <= Date.now() + skew + 500) toast('You ran out of time for the governor’s task.');
  if (guide) track(old.my, S.my);
}
// The look is kept in this browser. Changing it loads the page again, and a running game carries on.
const asked = new URLSearchParams(location.search).get('look');
if (LOOKS_LIST[asked]) localStorage.setItem('rt.look', asked);
const look = LOOKS_LIST[localStorage.getItem('rt.look')] ? localStorage.getItem('rt.look') : 'real';
document.documentElement.dataset.look = look;
// ---- guided first trip ----
// It runs once for each browser. The trip is kept for this tab, so a reload does not lose it.
const newTrip = () => ({ paid: {}, made: null, trips: 0, lesson: 0, filled: false });
let guide = localStorage.getItem('rt.guide') !== 'done', tip = null, trip, coach = !localStorage.getItem('rt.fought');
const words = (t) => (touch.matches ? t.replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap') : t);
try { trip = JSON.parse(sessionStorage.getItem('rt.trip')); } catch { /* start fresh */ }
trip ??= newTrip();
function track(old, now) {
  if (old.port && !now.port) trip.trips++;
  if (now.orders > old.orders && trip.lesson > 1) trip.filled = true;
  if (old.port && now.port) for (const g of G) {
    const d = (now.cargo[g] || 0) - (old.cargo[g] || 0), gold = old.cash - now.cash;
    if (d > 0 && gold > 0) { const p = (trip.paid[g] ??= [0, 0]); p[0] += d; p[1] += gold; }
    if (d < 0 && gold < 0) { const [n, sum] = trip.paid[g] || [1, GOODS[g].base]; trip.made = (trip.made || 0) - gold + (d * sum) / n; delete trip.paid[g]; }
  }
  sessionStorage.setItem('rt.trip', JSON.stringify(trip));
}
function guideStep() {
  if (S?.phase !== 'play') return null;
  const f = inFight();
  if (f ? !coach || B.over : !guide) return null;
  const me = f && B.units.find((u) => u.id === B.me), battle = f && { fleeing: B.fleeing, hull: me ? me.hull / me.max : 1, board: B.board && B.crew, foes: B.units.filter((u) => u.side !== B.side && u.state === 'up').length, pots: B.pot && B.ready };
  return nextStep({ my: S.my, market: S.market, trip, screen: { battle, chart: ui.chart, open: ui.open, sel: ui.sel, who: ui.who || ui.clash, waiting: meP().v?.held != null, free: meP().v?.free, touch: touch.matches } });
}
let shown = null;
function movePointer() {
  const box = $('pointer'), t = tip?.point && [...$('game').querySelectorAll(tip.point)].find((x) => x.getClientRects().length), r = t?.getBoundingClientRect(), side = ui.tab && $(ui.tab === 'crew' ? 'right' : 'left');
  // Only point at something the player can really see and press.
  box.hidden = !r || !r.width || t.disabled || $('banner').classList.contains('show') || (side && !side.contains(t) && !$('tabs').contains(t));
  if (box.hidden) return;
  // In a table an arrow would cover the button above, so the button gets a frame instead.
  const table = !!t.closest('td'), ring = table || (touch.matches && t.matches('.sign3,#tabs button')), clip = table && t.closest('.sheet').getBoundingClientRect(), out = table && (r.bottom > clip.bottom || r.top < clip.top);
  box.classList.toggle('frame', ring);
  if (table && shown !== tip.point) { shown = tip.point; if (out) t.scrollIntoView({ block: 'nearest' }); } else if (!table) shown = null; // once, so the list stays free to scroll
  if (out) { box.hidden = true; return; }
  box.style.width = ring ? `${r.width + 14}px` : ''; box.style.height = ring ? `${r.height + 14}px` : '';
  box.style.transform = ring ? `translate(${r.left - 7}px, ${r.top - 7}px)` : `translate(${r.left + r.width / 2 - 24}px, ${Math.max(0, r.top - 50)}px)`;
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
const btn = (m, text, { off = false, cls = '' } = {}) => `<button class="${cls}"${(m.a === 'buy' && !m.job) || m.a === 'sell' ? ` data-${m.a}="${m.g}"` : ''} data-do="${esc(JSON.stringify(m))}" ${off ? 'disabled' : ''}>${text}</button>`;
const uib = (u, text, cls = '') => `<button class="${cls}" data-ui="${u}">${text}</button>`;

// ---- home and lobby ----
let make = { minutes: 20, bots: 1, level: 'normal' }, dressing = false, codeText = '';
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
const LENGTHS = [[10, '10 minutes'], [20, '20 minutes'], [40, '40 minutes']], BOTS = [[0, 'None'], [1, '1'], [2, '2'], [3, '3']], SKILL = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];
function home() {
  page('home'); if (!S) setScene('home');
  if (dressing) return paint('home', `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${chartBase()}</svg>${dresser()}`);
  const old = $('name')?.value ?? localStorage.getItem('rt.name') ?? '', code = $('code')?.value ?? (codeText || null) ?? new URLSearchParams(location.search).get('game') ?? '';
  let back; try { back = JSON.parse(localStorage.getItem(SEAT)); } catch { /* none */ }
  const pick = (key, list) => list.map(([v, t]) => uib(`make:${key}:${v}`, t, make[key] === v ? 'on' : '')).join('');
  if (paint('home', `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${chartBase()}</svg>
    <div class="sheet"><h1>Rival Tides</h1><p>Trade between eight harbours, fight pirates, and finish the year richer than your friends.</p>
    <section class="me"><button class="mug" data-ui="dress:open" aria-label="Change your captain">${portrait(face)}</button><div><label for="name">Your captain’s name</label><input id="name" maxlength="18" autocomplete="off">${uib('dress:open', 'Change your captain')}</div></section>
    <section><h3>Join a friend</h3><div class="row"><input id="code" maxlength="4" placeholder="Code" aria-label="Game code" autocomplete="off">${uib('join', 'Join game', 'main')}${back ? uib('back', back.left ? `Take back your captain in ${esc(back.code)}` : `Return to game ${esc(back.code)}`) : ''}</div></section>
    <section><h3>Start a new game</h3><p class="quiet">Length</p><div class="row">${pick('minutes', LENGTHS)}</div>
    <p class="quiet">Computer captains</p><div class="row">${pick('bots', BOTS)}</div>${make.bots ? `<p class="quiet">How good they are</p><div class="row">${pick('level', SKILL)}</div>` : ''}<div class="row" style="margin-top:14px">${uib('create', 'Create game', 'main')}</div></section>
    <section><h3>Look</h3><div class="row">${Object.entries(LOOKS_LIST).map(([k, t]) => uib(`look:${k}`, t, k === look ? 'on' : '')).join('')}</div></section>
    ${homeErr ? `<p class="up" role="alert" style="margin-top:12px">${esc(homeErr)}</p>` : ''}</div>`)) { $('name').value = old; $('code').value = code; }
}
function lobby() {
  const host = S.host === S.me, set = (key, list) => list.map(([v, t]) => btn({ a: 'setup', [key]: v }, t, { cls: S[key] === v ? 'on' : '' })).join('');
  paint('home', `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${chartBase()}</svg>
    <div class="sheet"><p>Game code</p><h1 class="code">${S.code}</h1><p>Friends open this page and type the code. The game lasts ${S.minutes} minutes.${host || !S.bots ? '' : ` Computer captains: ${S.level}.`}</p><div class="row" style="margin-top:12px">${uib('copy', 'Copy invite link')}</div>
    <section><h3>Captains</h3>${S.players.map((p) => `<p class="who" style="padding:5px 0">${flag(p.flag)} ${esc(p.name)}${p.id === S.me ? ' (you)' : ''}${p.bot ? ' <span class="quiet">computer</span>' : ''}${p.on ? '' : ' <span class="quiet">offline</span>'}</p>`).join('')}</section>
    ${host ? `<section><h3>Settings</h3><p class="quiet">Length</p><div class="row">${set('minutes', LENGTHS)}</div><p class="quiet">Computer captains</p><div class="row">${set('bots', BOTS)}</div>${S.bots ? `<p class="quiet">How good they are</p><div class="row">${set('level', SKILL)}</div>` : ''}</section>` : ''}
    <section class="row">${host ? btn({ a: 'start' }, 'Start the year', { cls: 'main' }) : '<p>Waiting for the host to start.</p>'}${btn({ a: 'quit' }, 'Leave')}</section></div>`);
}

// ---- game screens ----
// Which place the player is in, for the background sound and music.
const whereAmI = () => (S?.phase === 'over' ? (wonYear() ? 'won' : 'lost') : S?.phase !== 'play' ? 'home' : inFight() ? 'battle' : S.my?.port || 'sea');
function render() {
  setScene(whereAmI(), S?.phase === 'play' && S.month === 11);
  if (!S) return home();
  if (S.phase === 'lobby') { page('home'); return lobby(); }
  page('game');
  renderTop(); renderLeft(); renderRight(); renderStage();
}
let heard = null; // the last message seen on the Crew page
const hullNow = () => (B && !B.over ? B.units.find((u) => u.id === B.me)?.hull : null) ?? S.my.hull;
const inFight = () => B && (!B.over || Date.now() < showFightUntil);
function renderTop() {
  const left = Math.max(0, S.end - (Date.now() + skew)), day = Math.min(28, 1 + Math.floor((((S.end - S.t0 - left) / (S.end - S.t0)) * 12 % 1) * 28));
  paint('top', `<strong class="code">${S.code}</strong>${uib('copy', 'Invite')}${uib('sound', { all: 'Sound', effects: 'No music', off: 'Muted' }[soundLevel()])}${uib('leave', ui.leaving ? 'Sure?' : 'Leave')}`);
  // The log is painted here because its tab carries the date.
  tip = guideStep();
  const m = S.my, p = meP(), sh = SHIPS[m.ship], hull = hullNow(), clock = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`, last = S.month === 11 || S.phase === 'over', f = !!inFight();
  // On a phone these two bars replace the side panels, which open as pages.
  paint('strip', `<span><small>Cash</small>${n0(m.cash)}</span><span class="${hull / sh.hull < 0.35 ? 'up' : ''}"><small>Hull</small>${hull}/${sh.hull}</span><span><small>Cargo</small>${cargoUsed(m)}/${sh.cargo}</span><span><small>Place</small>${1 + S.players.filter((q) => q.worth > p.worth).length} of ${S.players.length}</span><span class="${last ? 'up' : ''}"><small>${MONTHS[S.month].slice(0, 3)}</small>${clock}</span>`);
  const said = S.chat.filter((c) => c.from && c.from !== S.me).at(-1)?.id || 0;
  if (ui.tab === 'crew' || heard == null) heard = said;
  paint('tabs', [['orders', 'Task'], ['notes', 'Prices'], ['cargo', 'Cargo'], ['ship', 'Captain'], ['crew', 'Crew']].map(([k, t], i) => `<button data-ui="tab:${k}" class="${(i > 2 ? ui.tab === k : ui.open === k && !ui.tab) ? 'on' : ''}" ${i < 3 && (f || S.phase === 'over') ? 'disabled' : ''}>${t}${k === 'crew' && said > heard ? '<i class="dot" aria-label="New message"></i>' : ''}</button>`).join(''));
  if ($('game').dataset.tab !== (ui.tab || '')) $('game').dataset.tab = ui.tab || '';
  paint('log', `<div class="date ${last ? 'last' : ''}">${S.phase === 'over' ? 'New Year’s Eve' : `${day} ${MONTHS[S.month]}`} <span class="num">${clock} left</span></div>${tip ? `<div class="logs guide" role="status">${tip.next ? uib('guideNext', 'Next', 'main') : uib('guideOff', tip.done ? 'Got it' : '<span class="wide">Skip the guide</span><span class="thin">Skip</span>')}<p>${esc(words(tip.text))}</p></div>` : `<div class="logs">${[...S.my.log].reverse().map((l) => `<p>${esc(l.text)}</p>`).join('') || '<p>Your voyage begins.</p>'}</div>`}${sign()}`);
}
// The wooden sign at the bottom right always holds the next big step.
function sign() {
  if (S.phase === 'over') return '';
  const v = meP().v, f = inFight();
  if (f) return btn({ a: 'flee' }, B.fleeing ? 'Running' : `Flee<small>${B.flee}% chance</small>`, { cls: 'sign3', off: B.fleeing || B.over });
  if (v?.free && v.stop) return btn({ a: 'sail', to: v.to }, `Sail to ${PORTS[v.to].name}`, { cls: 'sign3' });
  if (!S.my.port) return btn({ a: 'hold' }, v?.held != null ? 'Sail on' : 'Wait here', { cls: 'sign3' });
  return uib('chart', ui.chart ? 'Return to port' : 'Set sail', 'sign3');
}
const meP = () => S.players.find((p) => p.id === S.me);
function renderLeft() {
  const m = S.my, p = meP(), sh = SHIPS[m.ship], used = cargoUsed(m), hull = hullNow();
  const bar = (label, n, max, cls) => `<div class="gauge"><span>${label}</span><span>${n} / ${max}</span><div class="bar"><i class="${cls}" style="width:${Math.min(100, (100 * n) / max)}%"></i></div></div>`;
  paint('left', `<div class="name">${esc(p.name)}</div>${portrait(p.face)}<div class="purse"><dl><dt>Cash</dt><dd>${n0(m.cash)}</dd><dt>Bank</dt><dd>${n0(m.bank)}</dd><dt>Debt</dt><dd class="${m.debt ? 'up' : ''}">${n0(m.debt)}</dd></dl>
    ${bar('Hull', hull, sh.hull, hull / sh.hull < 0.35 ? 'low' : '')}${bar('Cargo', used, sh.cargo, 'hold')}
    ${[['orders', 'Task'], ['notes', 'Prices'], ['cargo', 'Cargo'], ['ship', 'Ship']].map(([k, t]) => uib(`open:${k}`, t, k === 'ship' ? '' : 'wide')).join('')}${uib('guideOn', 'Guide')}</div>`);
}
const doing = (q) => (!q.on ? 'offline' : q.fighting ? 'in battle' : q.port ? `in ${PORTS[q.port].name}` : q.v ? (q.v.free && !q.v.dock ? 'at sea' : `sailing to ${PORTS[q.v.to].name}`) : '');
function renderRight() {
  const list = [...S.players].sort((a, b) => b.worth - a.worth);
  paint('ranks', `<h3>Richest captains</h3><p class="quiet">All you own, minus debt</p>${list.map((q, i) => `<button class="rank ${q.id === S.me ? 'me' : ''}" data-ui="who:${q.id}"><span>${i + 1}</span>${flag(q.flag)}<span>${esc(q.name)}<small>${doing(q)}${q.pact ? ' · pact' : q.asking ? ' · offers a pact' : ''}${q.bounty ? ` · ${n0(q.bounty)} bounty` : ''}</small></span><span class="num">${n0(q.worth)}</span></button>`).join('')}`);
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
// The task stays in sight in the harbour and on the map.
const duty = () => { const c = S.my.task, got = Math.min(c.n, S.my.cargo[c.g] || 0), s = Math.max(0, Math.round((c.ends - Date.now() - skew) / 1000)); return `<div class="hint duty"><b>Task:</b> ${c.n} ${GOODS[c.g].name.toLowerCase()} to ${PORTS[c.to].name}. ${got < c.n ? `You have ${got}.` : 'All on board.'} <b class="${s < 20 ? 'up' : ''}">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b></div>`; };
function renderHud(chart) {
  const m = S.my, v = meP().v, held = v && v.held != null;
  if (S.phase === 'over') return paint('hud', '');
  if (chart && m.task && !v?.free) return paint('hud', duty());
  if (chart) return paint('hud', `<div class="hint">${m.port ? `Pick a harbour to sail to.${touch.matches ? ' Or steer with the stick.' : '<span class="wide"> Or steer with WASD or the arrow keys.</span>'}` : v.free ? (v.dock ? `Heading into ${PORTS[v.dock].name}. Keep going.` : `${v.stop ? 'Stopped at sea.' : 'You have the helm.'} Steer into a red square to dock.`) : touch.matches ? `${held ? 'Waiting at sea.' : `Sailing to ${PORTS[v.to].name}.`} Tap an island or use the stick to change course.` : `${held ? 'Waiting at sea.' : `Sailing to ${PORTS[v.to].name}.`} Pick a harbour to change course, or a nearby ship to attack it.<span class="wide"> Or steer with WASD or the arrow keys.</span>`}</div>`);
  const first = !m.log.some((l) => /^(Sold|Beaten)/.test(l.text));
  paint('hud', `<div class="hang">${PORTS[m.port].name}</div>${m.task ? duty() : first && !guide ? '<div class="hint tip">Buy something cheap at the market. Then set sail and sell it where it costs more.</div>' : ''}`);
}
function renderChart() {
  const m = S.my, v = meP().v;
  const ports = Object.entries(PORTS).map(([id, p]) => {
    const d = dockOf(id), job = S.my.task?.to === id, ev = S.events.find((e) => e.port === id);
    const tag = [ev && `${GOODS[ev.g].name} ${ev.mult > 1 ? 'expensive' : 'cheap'}`, job && 'your task', S.ban === id && 'no rum'].filter(Boolean).join(' · ');
    return `<g class="port" role="button" tabindex="0" data-ui="sel:${id}" aria-label="${p.name}"><circle cx="${p.x}" cy="${p.y}" r="${p.r}" style="fill:transparent;stroke:none"/>${ui.sel === id ? `<rect class="ring" x="${(d.x - 13).toFixed(1)}" y="${(d.y - 13).toFixed(1)}" width="26" height="26"/>` : ''}<rect x="${(d.x - 6).toFixed(1)}" y="${(d.y - 6).toFixed(1)}" width="12" height="12"/><text x="${p.x}" y="${p.y + 4}">${p.name}</text>${tag ? `<text class="tag" x="${p.x}" y="${p.y + 21}">${tag}</text>` : ''}</g>`;
  }).join('');
  const line = (pts) => `<path class="track" d="M${pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L')}"/>`;
  const plan = ui.sel && ui.sel !== m.port ? line(route(m.port ? dockOf(m.port) : myPos(), dockOf(ui.sel))) : v && !v.free ? line(v.pts) : '';
  const html = `<svg class="chart" viewBox="0 0 ${W} ${H}">${chartBase()}<g id="track"></g><g>${ports}</g><g id="clash"></g><g id="ships"></g></svg>`;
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
const HELLO = { market: 'Everything has a price, captain. Mine changes.', tavern: 'Sit down. Sailors talk more when someone else is paying.', governor: 'I need goods moved, and I pay well for it.', yard: 'She floats now. Let us keep it that way.', bank: 'Pirates have never robbed this bank. They bank here too.', lender: 'I never forget a face, or a sum.', store: 'Dry, locked, and the rats are friendly.' };
const keeper = (k) => `<div class="stack"><div class="sheet talk">${portrait(k)}<div><h2>${PLACES[k]}</h2><p>${HELLO[k]}</p></div>${uib('close', 'Leave')}</div><div class="sheet" role="dialog" aria-label="${PLACES[k]}">${PANELS[k]()}</div></div>`;
const taskCard = (deliver = '') => { const c = S.my.task, got = Math.max(0, (S.my.cargo[c.g] || 0) - (c.to === S.my.port && S.my.local[c.g] || 0)); return `<div class="offer"><div><strong>Take ${c.n} ${GOODS[c.g].name.toLowerCase()} to ${PORTS[c.to].name}</strong><div>${c.double ? 'Double pay: ' : 'Pays '}${n0(c.pay)}. ${ends(c.ends)} You have ${got} of ${c.n}.</div></div><div class="group">${deliver}${btn({ a: 'giveup' }, 'Give up')}</div></div>`; };
const OWN = {
  notes: () => ['Prices', notes()],
  orders: () => ['Task', S.my.task ? `${taskCard()}<p>Get the goods from any harbour except ${PORTS[S.my.task.to].name}. Then deliver them at the governor’s house there.</p>` : '<p>You have no task. Go to an island, visit the Governor and ask for one.</p>'],
  cargo: () => ['Cargo', `<dl class="big">${G.filter((g) => S.my.cargo[g]).map((g) => `<dt class="good">${icon(g)}${GOODS[g].name}</dt><dd>${S.my.cargo[g]}</dd>`).join('') || '<dt>No goods on board.</dt><dd></dd>'}<dt>Cannons (2 spaces each)</dt><dd>${S.my.guns}</dd><dt>Space used</dt><dd>${cargoUsed(S.my)} of ${SHIPS[S.my.ship].cargo}</dd></dl>`],
  ship: () => { const x = SHIPS[S.my.ship]; return [x.name, `${shipPic(S.my.ship, meP().flag)}<dl class="big"><dt>Hull</dt><dd>${S.my.hull} of ${x.hull}</dd><dt>Cannons</dt><dd>${S.my.guns} of ${x.guns}</dd><dt>Fire pots</dt><dd>${S.my.pot}</dd><dt>Chain shot</dt><dd>${S.my.chain}</dd><dt>Speed</dt><dd>${x.speed}</dd></dl>`]; },
};
const steps = (a, max) => [1000, 10000, 100000].filter((n) => n < max).map((n) => btn({ a, n }, n0(n))).join('') + btn({ a, n: Math.floor(max) }, `All ${n0(max)}`, { off: max < 1 });
const bestElsewhere = (g) => Object.entries(S.my.seen).filter(([p]) => p !== S.my.port).map(([p, s]) => [s.prices[g], p, s.m]).sort((a, b) => b[0] - a[0])[0];

const PANELS = {
  market() {
    const m = S.my, room = SHIPS[m.ship].cargo - cargoUsed(m), q = ui.qty;
    // The task's goods, with the exact amount still to buy.
    const task = jobHere(m, S.market);
    return `<div class="group amount" role="group" aria-label="Amount">${[5, 10, 50, 'max'].map((n) => uib(`qty:${n}`, n === 'max' ? 'Max' : n, q === n ? 'on' : '')).join('')}<span class="step"><button data-ui="more:-1" aria-label="One less" ${q === 'max' || q < 2 ? 'disabled' : ''}>-</button><b>${q === 'max' ? 'Max' : q}</b><button data-ui="more:1" aria-label="One more">+</button></span></div>
      <table><tr><th>Goods</th><th class="num">Price</th><th class="num">You have</th><th class="wide">Best seen elsewhere</th><th></th><th></th></tr>${G.map((g) => {
    const price = S.market[g], k = feel(g, price), most = maxBuy(price, m.cash, room), have = m.cargo[g] || 0, b = q === 'max' ? most : Math.min(q, most), s = q === 'max' ? have : Math.min(q, have), far = bestElsewhere(g), job = task?.g === g && task;
    return `<tr><td><div class="good">${icon(g)}<div>${GOODS[g].name}<small class="${k < 0.8 ? 'down' : k > 1.25 ? 'up' : ''}">${k < 0.8 ? 'cheap<span class="wide"> here</span>' : k > 1.25 ? 'expensive<span class="wide"> here</span>' : 'usual<span class="wide"> price</span>'}</small></div></div></td><td class="num">${n0(price)}</td><td class="num">${have || ''}</td><td class="wide">${far ? `${n0(far[0])}<small>${PORTS[far[1]].name}, ${MONTHS[far[2]].slice(0, 3)}</small>` : '<span class="quiet">not seen yet</span>'}</td><td>${btn({ a: 'buy', g, n: b }, b > 0 ? `Buy ${b}<small>${n0(buyCost(price, b))}</small>` : 'Buy', { off: b < 1 })}</td><td>${btn({ a: 'sell', g, n: s }, s > 0 ? `Sell ${s}<small>${n0(sellGain(price, s))}</small>` : 'Sell', { off: s < 1 })}</td></tr>${job ? `<tr class="jobrow"><td colspan="6">${btn({ a: 'buy', g, n: job.need, job: job.id }, `Buy ${job.need} for your task. ${PORTS[job.to].name} pays ${n0(job.pay)}`, { cls: 'job' })}</td></tr>` : ''}`;
  }).join('')}</table><p class="quiet">Buying a lot raises the price for everyone. Selling a lot lowers it.${S.ban === S.my.port ? ' Customs here seizes any black rum you bring in this month.' : ''}</p>`;
  },
  tavern: () => `<p>Buy a round for ${ROUND_PRICE} gold and the sailors will tell you something true about prices.</p><div class="group">${btn({ a: 'round' }, 'Buy a round', { cls: 'main', off: S.my.cash < ROUND_PRICE })}</div><h3>What you have heard</h3>${tips()}`,
  governor: () => {
    const c = S.my.task, left = Math.ceil((S.my.askAt - Date.now() - skew) / 1000);
    if (!c) return `<p>${left > 0 ? `You gave up a task. Come back in ${left} seconds.` : 'I may have work for you. Ask me for a task, take the goods where I say, and you will be paid well there.'}</p><div class="group">${btn({ a: 'task' }, 'Ask for a task', { cls: 'main', off: left > 0 })}</div>`;
    const here = c.to === S.my.port, got = (S.my.cargo[c.g] || 0) - (here && S.my.local[c.g] || 0);
    return `${taskCard(here ? btn({ a: 'deliver', id: c.id }, 'Deliver', { cls: 'main', off: got < c.n }) : '')}<p>${here ? (got < c.n ? 'Goods bought in this harbour do not count.' : 'All here. Well done, captain.') : `Bring the goods to the governor in ${PORTS[c.to].name}.`}</p>`;
  },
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
const ends = (t) => { const s = Math.max(0, Math.round((t - Date.now() - skew) / 5000) * 5); return s > 60 ? `About ${Math.round(s / 60)} min left.` : `${s} seconds left.`; };
const tips = () => (S.my.tips.length ? S.my.tips.filter((t) => t.m >= S.month).map((t) => `<p>${esc(t.text)}</p>`).join('') : '<p class="quiet">Nothing yet.</p>');
function notes() {
  const seen = Object.entries(S.my.seen);
  return `<p class="quiet">Prices from your last visit to each harbour.</p><div style="overflow:auto"><table><tr><th>Harbour</th>${G.map((g) => `<th class="num">${GOODS[g].name}</th>`).join('')}</tr>${seen.map(([p, s]) => `<tr><td>${PORTS[p].name}<small>${MONTHS[s.m]}</small></td>${G.map((g) => { const k = feel(g, s.prices[g]); return `<td class="num ${k < 0.8 ? 'down' : k > 1.25 ? 'up' : ''}">${n0(s.prices[g])}</td>`; }).join('')}</tr>`).join('')}</table></div><h3>Tavern talk</h3>${tips()}`;
}
function harbourCard() {
  const id = ui.sel, m = S.my, p = PORTS[id], s = m.seen[id], secs = lengthOf(route(m.port ? dockOf(m.port) : myPos(), dockOf(id))) / (45 * SHIPS[m.ship].speed), job = m.task?.to === id && m.task;
  const cargo = G.filter((g) => m.cargo[g]);
  return sheet(p.name, `<p>${id === m.port ? 'You are here.' : `About ${Math.max(2, Math.round(secs / 2) * 2)} seconds away.`} ${p.has.map((h) => PLACES[h]).join(', ')}.</p>${S.ban === id && m.cargo.rum ? '<p class="up">Your black rum will be seized here.</p>' : ''}
    ${id === m.port ? '' : btn({ a: 'sail', to: id }, m.port ? 'Sail here' : 'Change course', { cls: 'main' })}
    ${job ? `<p><strong>Your task:</strong> bring ${job.n} ${GOODS[job.g].name.toLowerCase()}, pays ${n0(job.pay)}</p>` : ''}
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
// The end of the year: fireworks for the richest captain, a sinking ship for everyone else.
const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const wonYear = () => S.final.find((f) => f.id === S.me)?.worth === S.final[0].worth;
function results() {
  const who = (f) => S.players.find((x) => x.id === f.id), won = wonYear(), place = S.final.findIndex((f) => f.id === S.me), top = S.final[0], mine = S.final[place];
  const line = !won ? `${esc(who(top).name)} is the richest captain. You came ${nth(place + 1)}, ${n0(top.worth - mine.worth)} gold behind.` : S.final.length > 1 ? 'You are the richest captain in the Gilded Sea.' : `You finished the year with ${n0(mine.worth)} gold.`;
  const crown = '<svg class="crown" viewBox="0 0 14 9" aria-hidden="true"><path fill="#3a1a12" d="M0 0h3v2h1v1h1V2h1V0h2v2h1v1h1V2h1V0h3v9H0z"/><path fill="#ffcf4a" d="M1 1h1v2h1v1h2V3h1V1h2v2h1v1h2V3h1V1h1v5H1z"/><path fill="#c9742a" d="M1 7h12v1H1z"/><path fill="#c0281a" d="M4 5h1v1H4zM9 5h1v1H9z"/></svg>';
  return `<div class="finale ${won ? 'won' : 'lost'}"><div class="show" aria-hidden="true">${won ? '<i></i><i></i><i></i><i></i><i></i><i></i>' : ''}</div>
    <h1>${won ? 'Victory!' : 'Defeated'}</h1><p class="line">${line}</p><div class="boat" aria-hidden="true">${shipPic(S.my.ship, won ? meP().flag : null)}</div>
    <div class="sheet" role="dialog" aria-label="${won ? 'Victory' : 'Defeated'}"><div class="end"><div class="champ">${crown}${portrait(who(top).face)}</div><div class="board"><table><tr><th></th><th>Captain</th><th class="num">Worth</th><th class="num">Voyages</th><th class="num">Ships sunk</th></tr>${S.final.map((f, i) => `<tr class="${f.id === S.me ? 'mine' : ''}"><td>${i + 1}</td><td><span class="who">${flag(who(f).flag)} ${esc(who(f).name)}</span></td><td class="num">${n0(f.worth)}</td><td class="num">${f.trips}</td><td class="num">${f.sunk}</td></tr>`).join('')}</table></div></div>
    ${S.awards?.length ? `<div class="awards">${S.awards.map((a) => `<div><small>${a.title}</small><b>${esc(who(a).name)}</b><span>${a.text}</span></div>`).join('')}</div>` : ''}
    ${S.again.length ? `<p class="ready">${esc(S.again.join(', '))} ${S.again.length > 1 ? 'are' : 'is'} ready for another game.</p>` : ''}<div class="group">${btn({ a: 'again' }, 'Play again together', { cls: 'main' })}${btn({ a: 'quit' }, 'Back to the start')}</div></div></div>`;
}
function renderFight() {
  if (!inFight()) return;
  const enter = leaving('fight', myPos());
  $('fight').hidden = false; $('scene').hidden = true;
  if (enter) { fight.near = meP()?.v?.to; fight.draw(); enter(); windowChanged('', null); }
  paint('panel', '');
  const over = B.over, early = B.now - B.begun < 2500;
  paint('hud', over ? '' : `<div class="group">${btn({ a: 'special', k: 'pot' }, `Fire pot<span class="wide">, burns all</span> (${B.pot})`, { cls: 'big', off: !B.pot || !B.ready || early })}${btn({ a: 'special', k: 'chain' }, `Chain shot<span class="wide">, slows one</span> (${B.chain})`, { cls: 'big', off: !B.chain || !B.ready || early })}${btn({ a: 'board' }, B.board ? `Board<span class="wide">, takes cargo</span> (${B.board}%)` : 'Board<span class="wide"> when half sunk</span>', { cls: 'big', off: !B.board || !B.crew || early || B.fleeing })}</div>
    <div class="group">${B.units.filter((u) => u.side !== B.side && u.state === 'up').map((u) => btn({ a: 'target', id: u.id }, `Aim: ${esc(u.name)}`, { cls: B.target === u.id ? 'on' : '' })).join('')}</div>`);
  if (S) { renderLeft(); renderTop(); }
}

// ---- steering by hand ----
const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const down = new Set();
let pad = null; // the thumb stick on phones: null when nobody holds it
let course = '0,0'; // the last direction sent
const canSteer = () => S?.phase === 'play' && !!S.my && !inFight() && !meP().fighting && (!S.my.port || ui.chart);
function helm() {
  const can = canSteer(), stage = $('stage'), thumb = can && touch.matches;
  if ($('stick').hidden === thumb) { $('stick').hidden = !thumb; stage.classList.toggle('thumb', thumb); }
  if (!can) { course = '0,0'; if (pad) movePad(null); return; }
  const way = (i) => Math.sign([...down].reduce((n, k) => n + KEYS[k][i], pad ? pad[i] : 0)), dx = way(0), dy = way(1), want = `${dx},${dy}`;
  if (want === course || ws?.readyState !== 1) return;
  course = want;
  send({ a: 'steer', dx, dy, from: S.my.port });
  if ((dx || dy) && (ui.sel || ui.open)) { ui.sel = ui.open = null; render(); }
}
const letGo = () => { down.clear(); movePad(null); helm(); };
// The thumb stick has eight directions, like the keys. A small touch near the middle does nothing.
function movePad(e) {
  const box = $('stick'), knob = $('knob');
  if (!e) { pad = null; knob.style.transform = ''; return; }
  const r = box.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, l = Math.hypot(x, y), k = Math.min(1, (r.width * 0.3) / (l || 1));
  const way = (n) => (l < 12 || Math.abs(n) / l < 0.383 ? 0 : Math.sign(n));
  pad = [way(x), way(y)]; knob.style.transform = `translate(${Math.round(x * k)}px,${Math.round(y * k)}px)`;
}
$('stick').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); $('stick').setPointerCapture(e.pointerId); movePad(e); helm(); });
$('stick').addEventListener('pointermove', (e) => { if (pad) { movePad(e); helm(); } });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) $('stick').addEventListener(t, () => { if (pad) { movePad(null); helm(); } });
$('stick').addEventListener('contextmenu', (e) => e.preventDefault());
// On a tall phone the map moves up a little to leave room for the stick.
function fitMap() {
  const s = $('stage'), h = s.clientHeight, room = h - (s.clientWidth * H) / W, tall = room > 230, lift = !touch.matches || room < 100 ? 0 : tall ? room / 2 - 84 : room / 2; // a short phone puts the map at the very top
  s.style.setProperty('--lift', `${Math.max(0, Math.round(lift))}px`); s.classList.toggle('tall', tall);
}
new ResizeObserver(fitMap).observe($('stage'));
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return letGo();
  if (!KEYS[e.code] || !canSteer() || e.target.closest?.('input,textarea,select')) return;
  e.preventDefault();
  down.add(e.code); helm();
});
document.addEventListener('keyup', (e) => { if (down.delete(e.code)) helm(); });
document.addEventListener('focusin', (e) => { if (e.target.matches('input,textarea,select')) letGo(); });
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });

// ---- input ----
const UI = {
  look: (k) => { localStorage.setItem('rt.look', k); const u = new URL(location.href); u.searchParams.delete('look'); location.replace(u); },
  guideNext: () => { trip.lesson = (trip.lesson || 0) + 1; sessionStorage.setItem('rt.trip', JSON.stringify(trip)); },
  tab: (k) => { if (k === 'ship' || k === 'crew') ui.tab = ui.tab === k ? '' : k; else { const same = ui.open === k && !ui.tab; ui.tab = ''; ui.open = same ? null : k; ui.who = ui.clash = null; } },
  guideOn: () => { guide = true; coach = true; trip = newTrip(); ui.qty = 'max'; sessionStorage.removeItem('rt.trip'); }, guideOff: () => { if (inFight()) { coach = false; localStorage.setItem('rt.fought', '1'); return; } guide = false; localStorage.setItem('rt.guide', 'done'); },
  open: (k) => { ui.open = ui.open === k ? null : k; ui.who = ui.clash = null; }, close: () => { ui.open = ui.sel = ui.who = ui.clash = null; },
  sel: (id) => { ui.sel = id; ui.who = ui.clash = ui.open = null; }, who: (id) => { ui.who = Number(id); ui.clash = null; }, clash: (id) => { ui.clash = Number(id); ui.who = null; },
  more: (d) => { ui.qty = Math.min(500, Math.max(1, (ui.qty === 'max' ? 0 : ui.qty) + Number(d))); },
  qty: (n) => { ui.qty = n === 'max' ? n : Number(n); }, chart: () => { ui.clash = null; ui.chart = !ui.chart; ui.open = ui.sel = ui.who = null; }, sound: toggleSound,
  dress: (k) => { if (k === 'open') { saveName(); codeText = $('code').value; dressing = true; } else if (k === 'done') dressing = false; else setFace(PARTS.map((p) => (p === 'beard' && Math.random() < 0.5 ? 0 : Math.floor(Math.random() * countOf(p)))).join('-')); },
  part: (i, d) => { const f = face.split('-').map(Number), n = countOf(PARTS[i]); f[i] = (f[i] + Number(d) + n) % n; setFace(f.join('-')); }, crew: (i) => setFace(CREW[i]),
  make: (k, v) => { make[k] = k === 'level' ? v : Number(v); }, back: () => { const s = localStorage.getItem(SEAT); if (s) { sessionStorage.setItem(SEAT, s); send({ a: 'rejoin', ...JSON.parse(s) }); } },
  create: () => { saveName(); send({ a: 'create', name: $('name').value, face, ...make }); }, join: () => { saveName(); const code = $('code').value.trim().toUpperCase(); let old; try { old = JSON.parse(localStorage.getItem(SEAT)); } catch { /* none */ }
    if (old?.left && old.code === code) return UI.back(); // back to the captain they left
    send({ a: 'join', name: $('name').value, face, code }); },
  copy: async () => { const url = `${location.origin}/?game=${S.code}`; try { await navigator.clipboard.writeText(url); toast('Invite link copied.'); } catch { toast(url); } },
  leave: () => { if (ui.leaving) { ui.leaving = false; send({ a: 'quit' }); } else { ui.leaving = true; setTimeout(() => { ui.leaving = false; if (S) renderTop(); }, 3000); } },
};
const saveName = () => localStorage.setItem('rt.name', $('name').value);
function press(el) {
  play('tap');
  if (el.dataset.do) { const m = JSON.parse(el.dataset.do); if (m.a === 'deliver') paid = Date.now(); send(m); if (m.a === 'sail') ui.sel = null; if (m.a === 'aid') ui.clash = null; return; }
  const [k, ...rest] = el.dataset.ui.split(':');
  if (['open', 'who', 'chart', 'guideOn'].includes(k)) ui.tab = ''; // show the page that was asked for
  UI[k](...rest);
  setTimeout(() => (S ? render() : home()), 0);
}
document.addEventListener('click', (e) => { const el = e.target.closest('[data-do],[data-ui]'); if (el && !el.disabled) press(el); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && S) { ui.tab = ''; UI.close(); render(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('g[data-ui]')) { e.preventDefault(); press(e.target); }
  if (e.key === 'Enter' && e.target.id === 'code') UI.join();
});
$('chat').addEventListener('submit', (e) => { e.preventDefault(); const t = $('chatText').value.trim(); if (t) send({ a: 'chat', text: t }); $('chatText').value = ''; });

(function loop() {
  if (S?.phase === 'play' || S?.phase === 'over') { if (inFight()) { fight.near = meP()?.v?.to; fight.draw(); } else if (!$('scene').hidden) moveShips(); }
  helm(); movePointer();
  requestAnimationFrame(loop);
})();
setInterval(() => { if (S?.phase === 'play') { renderTop(); if (S.my?.task && !inFight()) renderHud(ui.chart || !S.my.port); } }, 500);
await Promise.all([loadArt(look), document.fonts.load('20px "Rival Tides Pixel"')]);
home(); connect();
