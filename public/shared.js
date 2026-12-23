// Game data used by both the server and the browser.
export const W = 1000, H = 620;
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// swing: how far the price moves from normal. Costly goods move less.
export const GOODS = {
  salt: { name: 'Salt', base: 45, swing: 1 },
  timber: { name: 'Timber', base: 95, swing: 1 },
  oil: { name: 'Lamp oil', base: 230, swing: 0.85 },
  spice: { name: 'Spice', base: 520, swing: 0.7 },
  silk: { name: 'Silk', base: 1200, swing: 0.55 },
  powder: { name: 'Gunpowder', base: 2200, swing: 0.45 },
  rum: { name: 'Black rum', base: 3800, swing: 0.38 },
};

// x, y, r: the island. dock: the angle (degrees) where the harbour sits.
export const PORTS = {
  gull: { name: 'Gullhaven', x: 150, y: 135, r: 56, dock: 40, has: ['yard', 'bank', 'store'] },
  ember: { name: 'Port Cinder', x: 440, y: 100, r: 44, dock: 90, has: ['yard', 'lender'] },
  moss: { name: 'Mossfall', x: 800, y: 125, r: 62, dock: 140, has: ['bank', 'store'] },
  coral: { name: 'Coral Gate', x: 595, y: 270, r: 40, dock: 180, has: ['yard', 'lender', 'store'] },
  thorn: { name: 'Thornwick', x: 250, y: 335, r: 48, dock: 0, has: ['bank', 'lender'] },
  sable: { name: 'Sable Cay', x: 880, y: 385, r: 42, dock: 200, has: ['yard', 'store'] },
  lantern: { name: 'High Lantern', x: 480, y: 500, r: 54, dock: 290, has: ['yard', 'bank', 'store'] },
  bell: { name: 'Drownbell', x: 130, y: 530, r: 46, dock: 330, has: ['lender', 'store'] },
};
export const dockOf = (id) => {
  const p = PORTS[id], a = (p.dock * Math.PI) / 180;
  return { x: p.x + Math.cos(a) * (p.r + 16), y: p.y + Math.sin(a) * (p.r + 16) };
};

export const SHIPS = {
  cutter: { name: 'Cutter', cargo: 60, guns: 4, hull: 60, speed: 1.0, price: 10000 },
  schooner: { name: 'Schooner', cargo: 120, guns: 8, hull: 110, speed: 1.25, price: 45000 },
  brig: { name: 'Brigantine', cargo: 240, guns: 14, hull: 200, speed: 1.05, price: 160000 },
  galleon: { name: 'Galleon', cargo: 480, guns: 20, hull: 340, speed: 0.85, price: 480000 },
  frigate: { name: 'Frigate', cargo: 260, guns: 30, hull: 420, speed: 1.2, price: 650000 },
};
export const ARMS = {
  gun: { name: 'Cannon', price: 1500, note: 'Fires by itself. Takes 2 crates of space.' },
  pot: { name: 'Fire pot', price: 600, note: 'Burns every enemy ship.' },
  chain: { name: 'Chain shot', price: 600, note: 'Hits one ship hard and slows its guns.' },
};
export const MAX_AMMO = 20, GUN_SPACE = 2, SELL_CUT = 0.96, DEPTH = 0.0008;
export const STORE_PRICE = 20000, STORE_CAP = 300, ROUND_PRICE = 200;
export const REACH = 130; // how close ships must be to attack or join a battle

// Under 0.8 is cheap, over 1.25 is expensive, whatever the good.
export const feel = (g, price) => (price / GOODS[g].base) ** (1 / GOODS[g].swing);
export const cargoUsed = (p) => Object.values(p.cargo).reduce((a, b) => a + b, 0) + p.guns * GUN_SPACE;
// Buying pushes the price up crate by crate, selling pushes it down.
export const buyCost = (price, n) => Math.ceil((price * (Math.exp(DEPTH * n) - 1)) / DEPTH);
export const sellGain = (price, n) => Math.floor(((price * (1 - Math.exp(-DEPTH * n))) / DEPTH) * SELL_CUT);
export const maxBuy = (price, cash, room) => {
  let n = Math.max(0, Math.min(room, Math.floor(Math.log(1 + (cash * DEPTH) / price) / DEPTH)));
  while (n > 0 && buyCost(price, n) > cash) n--;
  return n;
};
export const repairCost = (p) => Math.ceil((SHIPS[p.ship].hull - p.hull) * ((SHIPS[p.ship].price * 0.1) / SHIPS[p.ship].hull));
export const tradeIn = (p) => Math.floor(SHIPS[p.ship].price * 0.6);

export function along(pts, f) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    seg.push(d); total += d;
  }
  let left = Math.min(1, Math.max(0, f)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) {
      const k = seg[i] ? Math.min(1, left / seg[i]) : 0, a = pts[i], b = pts[i + 1];
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, left: b.x < a.x };
    }
    left -= seg[i];
  }
  return { ...pts[0], left: false };
}
export const lengthOf = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);

// Straight lines, bent around any island in the way.
export function route(a, b, depth = 0) {
  if (depth < 5) {
    let hit = null;
    for (const p of Object.values(PORTS)) {
      const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
      const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
      const cx = a.x + dx * t, cy = a.y + dy * t, d = Math.hypot(cx - p.x, cy - p.y);
      if (t > 0.001 && t < 0.999 && d < p.r + 8 && (!hit || t < hit.t)) hit = { t, p, cx, cy, d, dx, dy };
    }
    if (hit) {
      const { p, d } = hit, l = Math.hypot(hit.dx, hit.dy);
      const nx = d > 1 ? (hit.cx - p.x) / d : -hit.dy / l, ny = d > 1 ? (hit.cy - p.y) / d : hit.dx / l;
      const w = { x: p.x + nx * (p.r + 24), y: p.y + ny * (p.r + 24) };
      return [...route(a, w, depth + 1), ...route(w, b, depth + 1).slice(1)];
    }
  }
  return [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
}

// Steering by hand: the line a ship follows while a direction is held. It slides along coasts
// and the edge of the map, and ends at the first harbour it reaches. skip: the harbour just left.
export const DOCKING = 22;
const LAND = [{ x: -125, y: 333, r: 162 }, { x: 1553, y: 1866, r: 1508 }, ...Object.values(PORTS)];
export function steer(from, dx, dy, skip = null) {
  const l = Math.hypot(dx, dy) || 1, ux = (dx / l) * 4, uy = (dy / l) * 4, pts = [{ x: from.x, y: from.y }];
  const far = (id, x, y) => Math.hypot(dockOf(id).x - x, dockOf(id).y - y);
  let { x, y } = from, px = 0, py = 0;
  for (let i = 0; i < 600; i++) {
    let nx = Math.min(W - 22, Math.max(22, x + ux)), ny = Math.min(H - 22, Math.max(22, y + uy));
    for (const c of LAND) {
      const d = Math.hypot(nx - c.x, ny - c.y), r = c.r + 10;
      if (d < r) { nx = c.x + ((nx - c.x) / d) * r; ny = c.y + ((ny - c.y) / d) * r; }
    }
    const mx = nx - x, my = ny - y;
    if (Math.hypot(mx, my) < 0.8) break; // up against a coast
    if (pts.length > 1 && Math.abs(mx * py - my * px) < 1e-6) pts.pop(); // still in a straight line
    pts.push({ x: nx, y: ny });
    x = nx; y = ny; px = mx; py = my;
    if (skip && far(skip, x, y) >= DOCKING) skip = null;
    const dock = Object.keys(PORTS).find((id) => id !== skip && far(id, x, y) < DOCKING);
    if (dock) return { pts: [...pts, dockOf(dock)], dock };
  }
  return { pts, dock: null };
}

// A captain's face is eight choices, written like 0-4-3-0-0-2-1-5.
export const FACE = {
  body: ['Woman', 'Man', 'In between'], skin: 8,
  hair: ['Shaved', 'Short', 'Long', 'Dreadlocks', 'Braids', 'Big curls', 'Mohawk', 'Topknot', 'Side cut', 'Wild'], dye: 8,
  beard: ['None', 'Stubble', 'Goatee', 'Full', 'Braided', 'Moustache', 'Long'],
  hat: ['None', 'Three corners', 'Skull hat', 'Bandana', 'Feather hat', 'Hood', 'Headscarf', 'Coin band'],
  mark: ['None', 'Eyepatch', 'Scarred eye', 'Black war paint', 'Skull paint', 'Tattoos', 'Nose chain', 'Red war paint', 'Gold tooth'], coat: 8,
};
export const PARTS = Object.keys(FACE), countOf = (k) => FACE[k].length ?? FACE[k];
export const CREW = ['0-5-3-0-0-2-7-0', '1-4-4-0-4-0-5-3', '0-2-8-6-0-0-2-2', '1-6-0-0-3-3-8-5', '2-3-6-7-0-0-3-4', '0-6-5-0-0-7-6-7', '1-1-9-3-6-1-1-1', '0-3-0-0-0-6-3-1', '1-7-3-5-3-4-6-0', '0-0-4-3-0-1-1-3', '2-5-7-0-1-5-5-2', '1-3-2-0-5-2-4-6'];
export const isFace = (v) => typeof v === 'string' && /^\d{1,2}(-\d{1,2}){7}$/.test(v) && v.split('-').every((n, i) => Number(n) < countOf(PARTS[i]));
