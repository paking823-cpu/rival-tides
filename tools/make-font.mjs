// Builds public/font.ttf, the game's own pixel font. Edit the letters below, then: node tools/make-font.mjs
// Each block starts with its characters. Rows are drawn side by side; rows 8 and 9 hang below the line.
import { writeFileSync } from 'node:fs';
const ART = `
A B C D E F G H
.##. ###. .### ###. #### #### .### #..#
#..# #..# #... #..# #... #... #... #..#
#..# #..# #... #..# #... #... #... #..#
#### ###. #... #..# ###. ###. #.## ####
#..# #..# #... #..# #... #... #..# #..#
#..# #..# #... #..# #... #... #..# #..#
#..# ###. .### ###. #### #... .### #..#

I J K L M N O P
### ..## #..# #... #...# #..# .##. ###.
.#. ...# #..# #... ##.## ##.# #..# #..#
.#. ...# #.#. #... #.#.# ##.# #..# #..#
.#. ...# ##.. #... #.#.# #.## #..# ###.
.#. ...# #.#. #... #...# #.## #..# #...
.#. #..# #..# #... #...# #..# #..# #...
### .##. #..# #### #...# #..# .##. #...

Q R S T U V W X Y Z
.##. ###. .### ##### #..# #...# #...# #..# #...# ####
#..# #..# #... ..#.. #..# #...# #...# #..# #...# ...#
#..# #..# #... ..#.. #..# #...# #...# #..# .#.#. ..#.
#..# ###. .##. ..#.. #..# #...# #.#.# .##. ..#.. .##.
#..# #.#. ...# ..#.. #..# .#.#. #.#.# #..# ..#.. .#..
#.## #..# ...# ..#.. #..# .#.#. ##.## #..# ..#.. #...
.### #..# ###. ..#.. .##. ..#.. #...# #..# ..#.. ####

a b c d e f g h
.... #... .... ...# .... .## .... #...
.... #... .... ...# .... #.. .... #...
.##. ###. .### .### .##. ### .### ###.
...# #..# #... #..# #..# #.. #..# #..#
.### #..# #... #..# #### #.. #..# #..#
#..# #..# #... #..# #... #.. #..# #..#
.### ###. .### .### .### #.. .### #..#
.... .... .... .... .... ... ...# ....
.... .... .... .... .... ... .##. ....

i j k l m n o p
# ..# #... # ..... .... .... ....
. ... #... # ..... .... .... ....
# ..# #..# # ####. ###. .##. ###.
# ..# #.#. # #.#.# #..# #..# #..#
# ..# ##.. # #.#.# #..# #..# #..#
# ..# #.#. # #.#.# #..# #..# #..#
# ..# #..# # #.#.# #..# .##. ###.
. #.# .... . ..... .... .... #...
. .#. .... . ..... .... .... #...

q r s t u v w x y z
.... ... .... .#. .... ..... ..... ... .... ....
.... ... .... .#. .... ..... ..... ... .... ....
.### #.# .### ### #..# #...# #...# #.# #..# ####
#..# ##. #... .#. #..# #...# #.#.# #.# #..# ..#.
#..# #.. .##. .#. #..# .#.#. #.#.# .#. #..# .#..
#..# #.. ...# .#. #..# .#.#. #.#.# #.# #..# #...
.### #.. ###. .## .### ..#.. .#.#. #.# .### ####
...# ... .... ... .... ..... ..... ... ...# ....
...# ... .... ... .... ..... ..... ... .##. ....

0 1 2 3 4 5 6 7 8 9
.##. .#. .##. ###. #..# #### .##. #### .##. .##.
#..# ##. #..# ...# #..# #... #... ...# #..# #..#
#..# .#. ...# ...# #..# ###. #... ..#. #..# #..#
#..# .#. ..#. .##. #### ...# ###. ..#. .##. .###
#..# .#. .#.. ...# ...# ...# #..# .#.. #..# ...#
#..# .#. #... ...# ...# #..# #..# .#.. #..# ...#
.##. ### #### ###. ...# .##. .##. .#.. .##. .##.

. , : ; ! ? ' " ’ - _ ( )
. .. . .. # .##. # #.# # ... .... .# #.
. .. . .. # #..# # #.# # ... .... #. .#
. .. # .# # ...# . ... . ... .... #. .#
. .. . .. # ..#. . ... . ### .... #. .#
. .. . .. # .#.. . ... . ... .... #. .#
. .. . .. . .... . ... . ... .... #. .#
# .# # .# # .#.. . ... . ... #### .# #.
. #. . #. . .... . ... . ... .... .. ..

/ % & + = * # @ < > [ ] $ ·
...# ##..# .##.. ... ... ... .#.#. .###. ..# #.. ## ## .#. .
...# ##..# #..#. ... ... #.# .#.#. #...# ..# #.. #. .# ### .
..#. ...#. #..#. .#. ### .#. ##### #.### .#. .#. #. .# #.. .
..#. ..#.. .##.. ### ... #.# .#.#. #.#.# #.. ..# #. .# ### #
.#.. .#... #.#.# .#. ### ... ##### #.### .#. .#. #. .# ..# .
#... #..## #..#. ... ... ... .#.#. #.... ..# #.. #. .# ### .
#... #..## .##.# ... ... ... .#.#. .###. ..# #.. ## ## .#. .
`;
const glyphs = [{ code: 0, rows: ['####', '#..#', '#..#', '#..#', '#..#', '#..#', '####'], w: 4 }, { code: 32, rows: [], w: 2 }];
for (const block of ART.trim().split(/\n\s*\n/)) {
  const [head, ...rows] = block.split('\n'), chars = head.split(' '), cells = rows.map((r) => r.split(' '));
  cells.forEach((c, i) => { if (c.length !== chars.length) throw new Error(`Row ${i + 1} of block ${head}`); });
  chars.forEach((ch, i) => glyphs.push({ code: ch.codePointAt(0), rows: cells.map((c) => c[i]), w: cells[0][i].length }));
}
glyphs.push({ ...glyphs.find((g) => g.code === 45), code: 0x2013 }, { ...glyphs.find((g) => g.code === 39), code: 0x2018 });
glyphs.sort((a, b) => a.code - b.code);

const U = 100, u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x & 0xffff, i * 2)); return b; }, u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
let pts = 0, cons = 0;
const shapes = glyphs.map((g) => { // one box for each run of pixels
  const boxes = [];
  g.rows.forEach((r, y) => { for (const m of r.matchAll(/#+/g)) boxes.push([m.index * U, (6 - y) * U - 1, (m.index + m[0].length) * U, (7 - y) * U + 1]); });
  if (!boxes.length) return Buffer.alloc(0);
  pts = Math.max(pts, boxes.length * 4); cons = Math.max(cons, boxes.length);
  const xs = [], ys = []; let px = 0, py = 0;
  for (const [a, b, c, d] of boxes) for (const [x, y] of [[a, b], [a, d], [c, d], [c, b]]) { xs.push(x - px); ys.push(y - py); px = x; py = y; }
  return pad(Buffer.concat([u16(boxes.length, Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))),
    u16(...boxes.map((_, i) => i * 4 + 3), 0), Buffer.alloc(boxes.length * 4, 1), u16(...xs), u16(...ys)]));
});
const loca = [0]; shapes.forEach((s) => loca.push(loca.at(-1) + s.length));
const real = glyphs.map((g, i) => [g.code, i]).filter(([c]) => c), n = real.length + 1, pow = 2 ** Math.floor(Math.log2(n));
const cmap = Buffer.concat([u16(4, 16 + n * 8, 0, n * 2, pow * 2, Math.log2(pow), (n - pow) * 2), u16(...real.map(([c]) => c), 0xffff), u16(0), u16(...real.map(([c]) => c), 0xffff), u16(...real.map(([c, i]) => i - c), 1), u16(...Array(n).fill(0))]);
const text = 'Rival Tides Pixel', names = [1, 2, 4, 6].map((id) => [id, Buffer.from(id === 2 ? 'Regular' : id === 6 ? 'RivalTidesPixel' : text, 'utf16le').swap16()]);
let at = 0; const nameT = Buffer.concat([u16(0, 4, 6 + 48), ...names.map(([id, b]) => { const r = u16(3, 1, 0x409, id, b.length, at); at += b.length; return r; }), ...names.map(([, b]) => b)]);
const N = glyphs.length, wide = Math.max(...glyphs.map((g) => g.w + 1)) * U;
const tables = {
  'OS/2': Buffer.concat([u16(4, 500, 400, 5, 0, 650, 700, 0, 140, 650, 700, 0, 480, 50, 250, 0), Buffer.alloc(10), u32(1, 0, 0, 0), Buffer.from('RVTD'), u16(0x40, 32, 0x2019, 800, -200, 0, 900, 300), u32(1, 0), u16(500, 700, 0, 32, 1)]),
  cmap: Buffer.concat([u16(0, 1, 3, 1), u32(12), cmap]), glyf: Buffer.concat(shapes),
  head: Buffer.concat([u32(0x10000, 0x10000, 0, 0x5f0f3cf5), u16(3, 1000), Buffer.alloc(16), u16(0, -201, wide, 800, 0, 8, 2, 1, 0)]),
  hhea: Buffer.concat([u32(0x10000), u16(800, -200, 0, wide, 0, 0, wide, 1, 0, 0, 0, 0, 0, 0, 0, N)]),
  hmtx: u16(...glyphs.flatMap((g) => [(g.w + 1) * U, 0])), loca: u32(...loca),
  maxp: Buffer.concat([u32(0x10000), u16(N, pts, cons, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]), name: nameT, post: Buffer.concat([u32(0x30000, 0), u16(-100, 50), u32(0, 0, 0, 0, 0)]),
};
const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + b.readUInt32BE(i)) >>> 0; return s; };
const keys = Object.keys(tables).sort(), k = keys.length, p2 = 2 ** Math.floor(Math.log2(k));
let off = 12 + k * 16; const dir = [u32(0x10000), u16(k, p2 * 16, Math.log2(p2), (k - p2) * 16)], body = [];
for (const t of keys) { const b = pad(tables[t]); dir.push(Buffer.from(t), u32(sum(b), off, tables[t].length)); body.push(b); off += b.length; }
const font = Buffer.concat([...dir, ...body]), headAt = font.readUInt32BE(12 + keys.indexOf('head') * 16 + 8);
font.writeUInt32BE((0xb1b0afba - sum(font)) >>> 0, headAt + 8);
writeFileSync(new URL('../public/font.ttf', import.meta.url), font);
console.log(`${N} letters, ${font.length} bytes`);
