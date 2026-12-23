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

// trip: { paid: { good: [crates, gold] }, made: gold earned or null }. screen: what is open now.
export function nextStep({ my, market, trip, screen }) {
  if (screen.fight) return { text: 'A battle! Your cannons fire by themselves. Click an enemy ship to aim at it. Click Fire pot to burn every enemy. Losing? Click Flee.' };
  if (trip.made != null) return { done: true, text: `${trip.made > 0 ? `You made ${num(trip.made)} gold.` : 'You sold your goods.'} That is the whole game: buy cheap, sail, sell for more. Later, visit a Shipyard for a bigger ship, and a Tavern for tips about prices.` };
  const held = Object.keys(my.cargo), leave = { point: '[data-ui="close"]' }, sail = '.sign3';
  if (!my.port) return screen.waiting ? { text: 'Your ship has stopped. Click Sail on.', point: sail } : { text: 'You are sailing. Wait a few seconds until you arrive.' };
  const market_ = { text: '', point: '[data-ui="open:market"]' };
  if (!held.length) {
    const b = bestBuy(my, market);
    if (!b) return { text: 'You are out of gold. A Moneylender can lend you some. Look for one on the islands.' };
    if (screen.chart) return { text: 'You have nothing to sell yet. Go back to the harbour first.', point: sail };
    if (screen.open === 'market') return { text: `${GOODS[b.g].name} is a good buy here. Click its Buy button.`, point: `[data-buy="${b.g}"]` };
    if (screen.open) return { text: 'Close this first.', ...leave };
    return { ...market_, text: 'Welcome, captain! You earn gold by buying goods here and selling them on another island. Click the Market.' };
  }
  // Goods on board: sell if this harbour pays more than we paid, or else move on.
  const deal = (g) => { const [n, gold] = trip.paid[g] || [1, GOODS[g].base]; return { g, each: gold / n, pays: sellGain(market[g], my.cargo[g]) / my.cargo[g] }; };
  const deals = held.map(deal).sort((a, b) => b.pays / b.each - a.pays / a.each), top = deals[0];
  if (top.pays > top.each * 1.03) {
    if (screen.chart) return { text: 'This harbour pays more than you paid. Go back and sell.', point: sail };
    if (screen.open === 'market') return { text: `You paid about ${num(top.each)} for each crate of ${low(top.g)}. Here you get about ${num(top.pays)}. Click Sell!`, point: `[data-sell="${top.g}"]` };
    if (screen.open) return { text: 'Close this first.', ...leave };
    return { ...market_, text: `Good news: ${low(top.g)} sells for more here than you paid. Click the Market.` };
  }
  const to = bestPort(my, top.g, top.each), name = PORTS[to].name;
  if (!screen.chart) {
    if (screen.open) return { text: 'Now leave the market.', ...leave };
    return { text: trip.trips ? `This island pays too little for your ${low(top.g)}. Keep it and try another. Click Set sail.` : 'You have goods. Now take them to another island. Click Set sail.', point: sail };
  }
  if (screen.open || screen.who) return { text: 'Close this first.', ...leave };
  if (screen.sel === to) return { text: `Click Sail here to go to ${name}.`, point: '[data-do*="sail"]' };
  return { text: `Each island has different prices. Click ${name}.`, point: `[data-ui="sel:${to}"]` };
}
