// The guided first trip. It looks at the game and answers: what to do next, and what to point at.
import { GOODS, PORTS, SHIPS, cargoUsed, maxBuy, buyCost, sellGain, dockOf, route, lengthOf } from './shared.js';

const low = (g) => GOODS[g].name.toLowerCase(), num = (n) => Math.round(n).toLocaleString('en-US');

// The good most likely to earn money from here. Rum is left out because customs can seize it.
export function bestBuy(my, market) {
  const room = SHIPS[my.ship].cargo - cargoUsed(my);
  let best = null;
  for (const g of Object.keys(GOODS)) {
    const n = g === 'rum' ? 0 : maxBuy(market[g], my.cash, room);
    if (!n) continue;
    const gain = sellGain(GOODS[g].base * 1.15, n) - buyCost(market[g], n);
    if (!best || gain > best.gain) best = { g, n, gain };
  }
  return best;
}
// A harbour known to pay more than we paid, or else the nearest one not visited yet.
export function bestPort(my, g, each) {
  const far = (p) => lengthOf(route(dockOf(my.port), dockOf(p))), others = Object.keys(PORTS).filter((p) => p !== my.port);
  const known = others.filter((p) => my.seen[p]?.prices[g] > each * 1.08).sort((a, b) => my.seen[b].prices[g] - my.seen[a].prices[g]);
  return known[0] || others.sort((a, b) => !!my.seen[a] - !!my.seen[b] || far(a) - far(b))[0];
}

const have = (my, c) => (my.cargo[c.g] || 0) - ((c.to === my.port && my.local?.[c.g]) || 0);
// The governor's task, when the missing goods can be bought in this market. need: how many are missing.
export function jobHere(my, market) {
  const c = my.task, need = c ? c.n - (my.cargo[c.g] || 0) : 0;
  return c && c.to !== my.port && need > 0 && need <= maxBuy(market[c.g], my.cash, SHIPS[my.ship].cargo - cargoUsed(my)) ? { ...c, need } : null;
}

const leave = { point: '[data-ui="close"]' }, sail = '.sign3', close = { text: 'Close this first.', ...leave };
function atSea(screen) {
  if (screen.free) return { text: `You have the helm. Steer with ${screen.touch ? 'the stick' : 'WASD or the arrow keys'} into a red square to dock, or click an island to sail there.` };
  return screen.waiting ? { text: 'Your ship has stopped. Click Sail on.', point: sail } : { text: 'You are sailing. Wait a few seconds until you arrive.' };
}
// The steps from a harbour to another island.
function goTo(to, why, screen) {
  const name = PORTS[to].name;
  if (!screen.chart) return screen.open ? { text: 'Now leave this window.', ...leave } : { text: `${why} Click Set sail.`, point: sail };
  if (screen.open || screen.who) return close;
  if (screen.sel === to) return { text: `Click Sail here to go to ${name}.`, point: '[data-do*="sail"]' };
  return { text: `${why} Click ${name}.`, point: `[data-ui="sel:${to}"]` };
}
// A building in this harbour, then a button inside it.
function visit(kind, title, why, button, screen) {
  if (screen.chart) return { text: `${why} Go back to the harbour.`, point: sail };
  if (screen.open === kind) return button;
  return screen.open ? close : { text: `${why} Click the ${title}.`, point: `[data-ui="open:${kind}"]` };
}
// The first battle. It says one thing at a time, for what is happening now.
export function battleStep(b) {
  if (b.fleeing) return { text: 'You are running. Hold on.' };
  if (b.hull < 0.35) return { text: 'Your ship is badly hurt. Click Flee! If you sink, you lose a quarter of your cash and half your cargo.', point: sail };
  if (b.board) return { text: `That ship is half sunk. Click Board to take it and its cargo. The number is your chance.`, point: `[data-do*='"board"']` };
  if (b.foes > 1 && b.pots) return { text: 'There is more than one enemy. Click Fire pot to burn them all at once.', point: `[data-do*='"pot"']` };
  return { text: 'A battle! Your cannons fire by themselves. Click an enemy ship to aim at it.' };
}
// The first task: ask a governor, get the goods, take them where they are wanted.
function taskStep({ my, market, trip, screen }) {
  if (trip.filled) return { done: true, text: 'Task finished! In December tasks pay double, and there is a bounty on the richest captain. Good luck!' };
  if (!my.port) return atSea(screen);
  const c = my.task;
  if (!c) return visit('governor', 'Governor', 'Governors pay well for small jobs, but you must ask first.', { text: 'Click Ask for a task.', point: `[data-do='{"a":"task"}']` }, screen);
  const name = PORTS[c.to].name;
  if (have(my, c) >= c.n) {
    if (c.to === my.port) return visit('governor', 'Governor', 'You have what the governor wants.', { text: `Click Deliver. You get ${num(c.pay)} gold.`, point: `[data-do='{"a":"deliver","id":${c.id}}']` }, screen);
    return goTo(c.to, `Take the ${low(c.g)} to ${name}.`, screen);
  }
  const job = jobHere(my, market);
  if (job) return visit('market', 'Market', `You need ${job.need} ${low(c.g)} for your task. You can buy it here.`, { text: `The green button buys just enough ${low(c.g)} for your task. Click it.`, point: `[data-do*='"job":${c.id}}']` }, screen);
  return { text: `You need ${c.n} ${low(c.g)} for ${name}, but you cannot get it here now. ${c.to === my.port ? 'Buy it in another harbour and bring it back.' : 'Sell something first to make room and earn gold.'}` };
}

// trip: { paid: { good: [crates, gold] }, made: gold earned or null, lesson, filled }. screen: what is open now.
export function nextStep(now) {
  const { my, market, trip, screen } = now;
  if (screen.battle) return battleStep(screen.battle);
  if (trip.made != null) {
    if (!trip.lesson) return { next: true, text: `${trip.made > 0 ? `You made ${num(trip.made)} gold.` : 'You sold your goods.'} That is the heart of it: buy cheap, sail, sell for more. Shipyards sell bigger ships.` };
    if (trip.lesson === 1) return { next: true, text: 'The captain worth the most when the year ends wins. Worth is all you own, minus your debt.', point: '#ranks,[data-ui="tab:crew"]' };
    return taskStep(now);
  }
  const held = Object.keys(my.cargo);
  if (!my.port) return atSea(screen);
  const market_ = { text: '', point: '[data-ui="open:market"]' };
  if (!held.length) {
    const b = bestBuy(my, market);
    if (!b) return { text: 'You are out of gold. A Moneylender can lend you some. Look for one on the islands.' };
    if (screen.chart) return { text: 'You have nothing to sell yet. Go back to the harbour first.', point: sail };
    if (screen.open === 'market') return { text: `${GOODS[b.g].name} is a good buy here. Click its Buy button.`, point: `[data-buy="${b.g}"]` };
    if (screen.open) return close;
    return { ...market_, text: 'Welcome, captain! You earn gold by buying goods here and selling them on another island. Click the Market.' };
  }
  // Goods on board: sell if this harbour pays more than we paid, or else move on.
  const deal = (g) => { const [n, gold] = trip.paid[g] || [1, GOODS[g].base]; return { g, each: gold / n, pays: sellGain(market[g], my.cargo[g]) / my.cargo[g] }; };
  const deals = held.map(deal).sort((a, b) => b.pays / b.each - a.pays / a.each), top = deals[0];
  if (top.pays > top.each * 1.03) {
    if (screen.chart) return { text: 'This harbour pays more than you paid. Go back and sell.', point: sail };
    if (screen.open === 'market') return { text: `You paid about ${num(top.each)} for each crate of ${low(top.g)}. Here you get about ${num(top.pays)}. Click Sell!`, point: `[data-sell="${top.g}"]` };
    if (screen.open) return close;
    return { ...market_, text: `Good news: ${low(top.g)} sells for more here than you paid. Click the Market.` };
  }
  const to = bestPort(my, top.g, top.each);
  return goTo(to, screen.chart ? 'Each island has different prices.' : trip.trips ? `This island pays too little for your ${low(top.g)}. Keep it and try another.` : 'You have goods. Now take them to another island.', screen);
}
