// The art studio. Run: node tools/studio/serve.mjs, open http://localhost:8840, and it can save pictures to public/art.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
const here = new URL('./', import.meta.url), pub = new URL('../../public/', import.meta.url);
createServer(async (q, r) => {
  try {
    const name = q.url.split('?')[0].slice(1) || 'index.html';
    if (q.method === 'POST') {
      if (!/^[\w.-]+\.(png|json)$/.test(name) || q.headers['sec-fetch-site'] !== 'same-origin') { r.writeHead(400).end(); return; }
      const b = []; for await (const c of q) b.push(c);
      await writeFile(new URL('art/' + name, pub), Buffer.concat(b)); r.end('ok'); return;
    }
    if (!/^[\w.-]+$/.test(name)) { r.writeHead(404).end(); return; }
    const type = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', glsl: 'text/plain', png: 'image/png' }[name.split('.').pop()];
const body = await readFile(new URL(name, here)).catch(() => readFile(new URL(name, pub)));
    r.writeHead(200, { 'content-type': type || 'text/plain', 'cache-control': 'no-store' }).end(body);
  } catch { r.writeHead(404).end(); }
}).listen(8840, '127.0.0.1', () => console.log('Studio on http://localhost:8840'));
