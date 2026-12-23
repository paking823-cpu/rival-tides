import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { accept } from './src/ws.js';
import { Room, cleanName } from './src/game.js';

const PORT = Number(process.env.PORT) || 8822;
const PUB = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json' };
const FILES = new Set(['index.html', 'style.css', 'app.js', 'art.js', 'battle.js', 'sound.js', 'guide.js', 'shared.js', 'icon.svg', 'pixel.js', 'looks.js', 'faces.js', 'scenes.js', 'font.ttf']);
const MAX_ROOMS = 200;
const rooms = new Map();

const server = createServer(async (req, res) => {
  const name = req.url.split('?')[0].slice(1) || 'index.html';
  if (req.method !== 'GET' || !(FILES.has(name) || /^art\/[\w.-]+\.(png|json)$/.test(name))) return res.writeHead(404).end('Not found');
  try {
    const body = await readFile(join(PUB, name));
    res.writeHead(200, {
      'content-type': TYPES[extname(name)] + (/\.(ttf|png)$/.test(name) ? '' : '; charset=utf-8'),
      'cache-control': /\.(ttf|png)$/.test(name) ? 'public, max-age=86400' : 'no-cache', // pictures are big, so browsers keep them for a day
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
    }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
});

const newCode = () => {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  for (;;) {
    const c = Array.from({ length: 4 }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
    if (!rooms.has(c)) return c;
  }
};

const seats = new Map(); // conn -> { room, p }
function sit(conn, room, p) {
  leave(conn);
  p.conn?.close();
  p.conn = conn;
  seats.set(conn, { room, p });
  conn.send({ k: 'seat', code: room.code, token: p.token, id: p.id });
  room.dirty = true;
}
function leave(conn) {
  const s = seats.get(conn);
  if (!s) return;
  seats.delete(conn);
  if (s.p.conn === conn) { s.p.conn = null; s.room.left(s.p); }
}

const latest = (room) => { while (room.next && rooms.get(room.next.code) === room.next) room = room.next; return room; };

const budget = new WeakMap();
function onMessage(conn, m) {
  const now = Date.now(), b = budget.get(conn) || { t: now, n: 40 };
  b.n = Math.min(40, b.n + ((now - b.t) / 1000) * 20); b.t = now;
  budget.set(conn, b);
  if (b.n < 1) return;
  b.n--;
  const no = (text) => conn.send({ k: 'err', m: text });
  if (m.a === 'create') {
    if (rooms.size >= MAX_ROOMS) return no('The server is full. Try again later.');
    const room = new Room(newCode(), { minutes: m.minutes, bots: m.bots, level: m.level }, now);
    if (process.env.YEAR_MS) room.len = Number(process.env.YEAR_MS); // only the tests set this
    rooms.set(room.code, room);
    return sit(conn, room, room.join(cleanName(m.name), false, m.face));
  }
  if (m.a === 'join' || m.a === 'rejoin') {
    let room = rooms.get(String(m.code || '').toUpperCase());
    if (room && m.a === 'join') room = latest(room); // an old invite link leads to the new game
    if (!room) return conn.send({ k: 'gone', m: 'No game has that code.' });
    if (m.a === 'rejoin') {
      const p = room.byToken(m.token);
      if (p) room.back(p);
      return p ? sit(conn, room, p) : conn.send({ k: 'gone', m: 'That seat is no longer there.' });
    }
    const p = room.join(cleanName(m.name), false, m.face);
    return p ? sit(conn, room, p) : no('That game is full or finished.');
  }
  const s = seats.get(conn);
  if (!s) return;
  if (m.a === 'quit') { const back = s.room.phase === 'play'; s.room.quit(s.p); leave(conn); return conn.send({ k: 'gone', m: '', back }); }
  if (m.a === 'again') { // the same crew meets in a new game with the same settings
    if (s.room.phase !== 'over') return no('This game is still running.');
    let room = latest(s.room);
    if (room.phase === 'over') {
      if (rooms.size >= MAX_ROOMS) return no('The server is full. Try again later.');
      const old = room;
      room = old.next = new Room(newCode(), { minutes: old.len / 60000, bots: old.bots, level: old.level }, now);
      rooms.set(room.code, room);
    }
    const p = room.join(s.p.name, false, s.p.face);
    if (!p) return no('That game is full.');
    const wasHost = s.room.boss === s.p.id;
    if (wasHost && room.phase === 'lobby') room.host = p.id;
    s.p.again = true; s.room.dirty = true;
    return sit(conn, room, p);
  }
  const err = s.room.act(s.p, m, now);
  if (err) no(err);
  else s.room.dirty = true;
}

server.on('upgrade', (req, socket, head) => {
  // Only pages served by this server may open a game connection.
  let same = !req.headers.origin;
  try { same ||= new URL(req.headers.origin).host === req.headers.host; } catch { /* bad origin */ }
  if (req.url !== '/ws' || !same) return socket.destroy();
  accept(req, socket, head, { onMessage, onClose: leave });
});

let beat = 0;
setInterval(() => {
  const now = Date.now();
  beat++;
  for (const room of rooms.values()) {
    try {
      room.tick(now);
      const people = [...room.players.values()].filter((p) => p.conn);
      for (const p of people) { const b = room.battleView(p); if (b) p.conn.send(b); }
      room.flush();
      if ((room.dirty && beat % 2 === 0) || beat % 20 === 0) {
        for (const p of people) p.conn.send(room.view(p, now));
        room.dirty = false;
      }
      if (people.length) room.lastSeen = now;
      if (now - room.lastSeen > 10 * 60000) rooms.delete(room.code); // empty for 10 minutes
    } catch (e) { console.error(`Room ${room.code}:`, e); }
  }
}, 100);

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use. Try: PORT=8823 npm start` : e);
  process.exit(1);
});
server.listen(PORT, () => {
  console.log(`Rival Tides is running.\n  This computer:  http://localhost:${PORT}`);
  for (const list of Object.values(networkInterfaces())) for (const n of list)
    if (n.family === 'IPv4' && !n.internal) console.log(`  Same Wi-Fi:     http://${n.address}:${PORT}`);
});
