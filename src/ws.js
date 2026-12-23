// A small WebSocket server (RFC 6455), so the game needs no installed packages.
// Text messages only, 4 KB limit per message.
import { createHash } from 'node:crypto';
const MAX = 4096;

export function accept(req, socket, head, { onMessage, onClose }) {
  const key = req.headers['sec-websocket-key'];
  if ((req.headers.upgrade || '').toLowerCase() !== 'websocket' || !key) return socket.destroy();
  const hash = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${hash}\r\n\r\n`);
  socket.setNoDelay(true);
  socket.setTimeout(0);

  let buf = head?.length ? Buffer.from(head) : Buffer.alloc(0), parts = [], size = 0, open = true, alive = true;
  const frame = (op, data) => {
    const n = data.length;
    const h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10);
    if (n >= 65536) { h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
    return Buffer.concat([h, data]);
  };
  const conn = {
    send(obj) {
      if (!open) return;
      if (socket.writableLength > 2_000_000) return conn.close(); // client far too slow
      socket.write(frame(1, Buffer.from(JSON.stringify(obj))));
    },
    close() {
      if (!open) return;
      open = false;
      clearInterval(beat);
      socket.end(frame(8, Buffer.alloc(0)));
      setTimeout(() => socket.destroy(), 500).unref();
      onClose(conn);
    },
  };
  const beat = setInterval(() => {
    if (!alive) return conn.close();
    alive = false;
    socket.write(frame(9, Buffer.alloc(0)));
  }, 15000);
  beat.unref();

  const read = () => {
    while (open && buf.length >= 2) {
      const fin = buf[0] & 128, op = buf[0] & 15;
      let n = buf[1] & 127, at = 2;
      if (!(buf[1] & 128) || n === 127) return conn.close();
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; }
      if (n > MAX) return conn.close();
      if (buf.length < at + 4 + n) return;
      const mask = buf.subarray(at, at + 4), data = Buffer.from(buf.subarray(at + 4, at + 4 + n));
      for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
      buf = buf.subarray(at + 4 + n);
      alive = true;
      if (op === 8) return conn.close();
      if (op === 9) { socket.write(frame(10, data)); continue; }
      if (op === 10) continue;
      parts.push(data); size += n;
      if (size > MAX) return conn.close();
      if (!fin) continue;
      const text = Buffer.concat(parts).toString('utf8');
      parts = []; size = 0;
      let msg;
      try { msg = JSON.parse(text); } catch { continue; }
      if (msg && typeof msg === 'object' && !Array.isArray(msg)) onMessage(conn, msg);
    }
  };
  socket.on('data', (d) => { buf = Buffer.concat([buf, d]); read(); });
  socket.on('error', () => conn.close());
  socket.on('close', () => conn.close());
  if (buf.length) setImmediate(read);
  return conn;
}
